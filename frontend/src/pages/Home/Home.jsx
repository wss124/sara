import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Row, Col, Progress, Segmented, Empty, Spin, Button, Tooltip, message } from 'antd';
import {
  AppstoreOutlined,
  FieldTimeOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  AuditOutlined,
  ReloadOutlined,
  ToolOutlined,
  UserOutlined,
  FileTextOutlined,
  WarningFilled,
  ArrowRightOutlined,
  CalendarOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { carregarDashboard, ouvirAtualizacoes } from '../../services/dashboardService';
import { listarTurnos } from '../../services/turnoService';
import { periodoDoTurno } from '../../utils/turnos';
import { getUsuarioLogado, responsavelPela } from '../../utils/format';
import { ICONES_TIPO } from '../Requests/constants';
import { capaDoRecurso } from '../../utils/recursoFoto';
import './Home.css';

// O painel atualiza na hora quando algo muda (avisos do servidor via SSE).
// O intervalo cobre o que muda só com o relógio, como uma reserva que começa
// às 14:00 ou uma devolução que passa a ficar atrasada.
const INTERVALO_MS = 60_000;

const FILTROS = [
  { label: 'Todos', value: 'TODOS' },
  { label: 'Em uso', value: 'OCUPADOS' },
  { label: 'Livres', value: 'LIVRES' },
  { label: 'Manutenção', value: 'MANUTENCAO' },
];

// Classe do card e texto principal de cada situação vinda da API
const SITUACOES = {
  LIVRE: { className: 'is-free', texto: () => 'Disponível agora' },
  AGUARDANDO_RETIRADA: { className: 'is-waiting', texto: () => 'Reservado, aguardando retirada' },
  EM_USO: { className: 'is-busy', texto: (r) => `Em uso até ${hora(r.atual.dataFim)}` },
  ATRASADO: {
    className: 'is-late',
    texto: (r) => `Devolução atrasada (era até ${hora(r.atual.dataFim)})`,
  },
  EM_MANUTENCAO: { className: 'is-maintenance', texto: () => 'Em manutenção' },
  INDISPONIVEL: { className: 'is-maintenance', texto: () => 'Indisponível' },
};

// Selo da reserva na agenda do dia
function seloDaAgenda(reserva) {
  if (reserva.status === 'CONCLUIDA') return 'Devolvido';
  if (reserva.status === 'EM_ANDAMENTO') return 'Em uso';
  if (dayjs().isAfter(reserva.dataInicio)) return 'Aguardando retirada';
  return null;
}

const NOMES_TIPO = { SALA: 'Sala', EQUIPAMENTO: 'Equipamento' };

// Linha de apoio do card: quem está com o recurso, quando é a próxima reserva
// ou onde ele fica
function detalheDoRecurso(r) {
  if (r.atual && r.ocupadoAgora) return { icone: <UserOutlined />, texto: responsavelPela(r.atual) };
  if (r.situacao === 'LIVRE') return { icone: <CalendarOutlined />, texto: descreverProxima(r.proxima) };
  if (r.localizacao) return { icone: <EnvironmentOutlined />, texto: r.localizacao };
  return null;
}

// Rótulo do filtro com a quantidade de recursos naquela situação
function rotuloFiltro(texto, quantidade) {
  return (
    <span className="occupancy-filter">
      <span>{texto}</span>
      <span className="occupancy-filter-count">{quantidade}</span>
    </span>
  );
}

// Quantos atrasados aparecem no aviso; o resto fica no balcão
const MAX_ATRASADOS = 3;

// "há 25 min", "há 2 h", "há 1 h 30 min", "há 3 dias"
function tempoDeAtraso(fim) {
  const minutos = Math.max(1, dayjs().diff(fim, 'minute'));
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas >= 48) return `há ${Math.floor(horas / 24)} dias`;
  const resto = minutos % 60;
  return resto ? `há ${horas} h ${resto} min` : `há ${horas} h`;
}

function hora(data) {
  return dayjs(data).format('HH:mm');
}

function descreverProxima(proxima) {
  if (!proxima) return 'Sem reservas futuras';
  const inicio = dayjs(proxima.dataInicio);
  const quando = inicio.isSame(dayjs(), 'day') ? 'hoje' : inicio.format('DD/MM');
  return `Próxima: ${quando} às ${inicio.format('HH:mm')}`;
}

function Home() {
  const navigate = useNavigate();
  const usuario = getUsuarioLogado();
  const isAdmin = usuario?.perfil === 'ADMIN';
  const primeiroNome = usuario?.nome?.split(' ')[0];

  const [dados, setDados] = useState(null);
  const [atualizando, setAtualizando] = useState(false);
  const [filtro, setFiltro] = useState('TODOS');
  const [turnos, setTurnos] = useState([]);
  const [turnoAgenda, setTurnoAgenda] = useState('TODOS');
  const [aoVivo, setAoVivo] = useState(false);
  // O erro aparece uma vez só, até o painel voltar a carregar
  const erroAvisado = useRef(false);

  const carregar = () => {
    setAtualizando(true);
    return carregarDashboard()
      .then((resposta) => {
        setDados(resposta);
        erroAvisado.current = false;
      })
      .catch((error) => {
        if (erroAvisado.current) return;
        erroAvisado.current = true;
        message.error(error.response?.data?.error || 'Erro ao carregar o dashboard.');
      })
      .finally(() => setAtualizando(false));
  };

  // Com a aba visível: canal de avisos aberto e atualização periódica. Com a
  // aba oculta, tudo pausa; ao voltar, o painel recarrega na hora.
  useEffect(() => {
    let fecharCanal = null;
    let timer = null;

    const ligar = () => {
      carregar();
      fecharCanal = ouvirAtualizacoes(carregar, setAoVivo);
      timer = setInterval(carregar, INTERVALO_MS);
    };
    const desligar = () => {
      fecharCanal?.();
      clearInterval(timer);
      fecharCanal = null;
      setAoVivo(false);
    };
    const aoMudarVisibilidade = () => {
      if (document.hidden) desligar();
      else if (!fecharCanal) ligar();
    };

    if (!document.hidden) ligar();
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => {
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      desligar();
    };
  }, []);

  useEffect(() => {
    listarTurnos()
      .then((lista) => setTurnos(lista.filter((t) => t.ativo)))
      .catch(() => {});
  }, []);

  if (!dados) {
    return (
      <div className="home-loading">
        <Spin size="large" />
      </div>
    );
  }

  const { recursos, minhas, pendentesGerais, ocupacao, reservasHoje } = dados;
  const taxa = recursos.total ? Math.round((recursos.ocupados / recursos.total) * 100) : 0;

  const stats = [
    {
      title: 'Recursos livres agora',
      value: recursos.livres,
      icon: <AppstoreOutlined />,
      color: '#2b5797',
      to: '/resources',
    },
    {
      title: 'Em uso ou reservados agora',
      value: recursos.ocupados,
      icon: <FieldTimeOutlined />,
      color: '#14305c',
      to: isAdmin ? '/handovers' : '/resources',
    },
    isAdmin
      ? {
          title: 'Em manutenção ou indisponíveis',
          value: recursos.emManutencao + recursos.indisponiveis,
          icon: <ToolOutlined />,
          color: '#b5462b',
          to: '/resources',
        }
      : {
          title: 'Minhas reservas aprovadas',
          value: minhas.aprovadas,
          icon: <CheckCircleOutlined />,
          color: '#2f7d55',
          to: '/requests',
        },
    isAdmin
      ? {
          title: 'Solicitações para aprovar',
          value: pendentesGerais,
          icon: <AuditOutlined />,
          color: '#b7862a',
          to: '/approvals',
        }
      : {
          title: 'Aguardando aprovação',
          value: minhas.pendentes,
          icon: <ClockCircleOutlined />,
          color: '#b7862a',
          to: '/requests',
        },
  ];

  // Mais atrasado primeiro
  const atrasados = ocupacao
    .filter((r) => r.situacao === 'ATRASADO' && r.atual)
    .sort((a, b) => dayjs(a.atual.dataFim).diff(b.atual.dataFim));

  const passaNoFiltro = (r, f) => {
    if (f === 'OCUPADOS') return r.ocupadoAgora;
    if (f === 'LIVRES') return r.situacao === 'LIVRE';
    if (f === 'MANUTENCAO') return r.situacao === 'EM_MANUTENCAO' || r.situacao === 'INDISPONIVEL';
    return true;
  };
  const ocupacaoFiltrada = ocupacao.filter((r) => passaNoFiltro(r, filtro));
  const opcoesFiltro = FILTROS.map((f) => ({
    value: f.value,
    label: rotuloFiltro(f.label, ocupacao.filter((r) => passaNoFiltro(r, f.value)).length),
  }));

  // Agenda do dia filtrada pelas reservas que caem no turno escolhido
  const turnoFiltro = turnos.find((t) => t.id === turnoAgenda);
  const agendaFiltrada = turnoFiltro
    ? (() => {
        const [inicio, fim] = periodoDoTurno(dayjs(), turnoFiltro);
        return reservasHoje.filter(
          (r) => dayjs(r.dataInicio).isBefore(fim) && dayjs(r.dataFim).isAfter(inicio)
        );
      })()
    : reservasHoje;

  return (
    <div className="home">
      <section className="home-hero">
        <div>
          <span className="home-hero-date">{dayjs().format('dddd, D [de] MMMM')}</span>
          <h1>{primeiroNome ? `Olá, ${primeiroNome}!` : 'Bem-vindo ao SARA'}</h1>
        </div>
        <Button
          type="primary"
          icon={isAdmin ? <AuditOutlined /> : <FileTextOutlined />}
          onClick={() => navigate(isAdmin ? '/approvals' : '/requests')}
        >
          {isAdmin ? 'Analisar pedidos' : 'Minhas solicitações'}
        </Button>
      </section>

      <div className="home-section-header">
        <h2 className="home-section-title">Visão geral</h2>
        {/* Selo discreto: o painel se atualiza sozinho; o horário fica na dica
            e o clique força uma nova carga */}
        <Tooltip
          title={`${
            aoVivo
              ? 'O painel muda sozinho assim que algo acontece.'
              : 'Sem conexão em tempo real; o painel atualiza a cada minuto.'
          } Atualizado às ${dayjs(dados.geradoEm).format('HH:mm:ss')}. Clique para atualizar.`}
        >
          <button
            type="button"
            className={`home-live${aoVivo ? ' is-on' : ''}`}
            onClick={carregar}
            aria-label={`Atualizar painel (atualizado às ${dayjs(dados.geradoEm).format('HH:mm:ss')})`}
          >
            {atualizando ? <ReloadOutlined spin /> : <i />}
            <span>{aoVivo ? 'Ao vivo' : 'Reconectando'}</span>
          </button>
        </Tooltip>
      </div>

      {isAdmin && recursos.atrasados > 0 && (
        <section className="late-panel" aria-label="Devoluções atrasadas">
          <div className="late-panel-header">
            <span className="late-panel-icon">
              <WarningFilled />
            </span>
            <div className="late-panel-titulo">
              <strong>
                {recursos.atrasados === 1
                  ? '1 devolução atrasada'
                  : `${recursos.atrasados} devoluções atrasadas`}
              </strong>
              <span>Registre a devolução no balcão ou fale com o responsável.</span>
            </div>
            <Button danger onClick={() => navigate('/handovers')}>
              Ver no balcão <ArrowRightOutlined />
            </Button>
          </div>

          {atrasados.length > 0 && (
            <ul className="late-list">
              {atrasados.slice(0, MAX_ATRASADOS).map((r) => (
                <li key={r.id}>
                  <img src={capaDoRecurso(r)} alt="" loading="lazy" />
                  <div className="late-info">
                    <span className="late-nome">{r.nome}</span>
                    <span className="late-quem">{responsavelPela(r.atual)}</span>
                  </div>
                  <div className="late-tempo">
                    <strong>{tempoDeAtraso(r.atual.dataFim)}</strong>
                    <span>era até {hora(r.atual.dataFim)}</span>
                  </div>
                </li>
              ))}
              {atrasados.length > MAX_ATRASADOS && (
                <li className="late-mais">e mais {atrasados.length - MAX_ATRASADOS} no balcão</li>
              )}
            </ul>
          )}
        </section>
      )}

      <Row gutter={[16, 16]}>
        {stats.map((stat) => (
          <Col xs={24} sm={12} lg={6} key={stat.title}>
            <button type="button" className="stat-card" onClick={() => navigate(stat.to)}>
              <div
                className="stat-icon"
                style={{ color: stat.color, background: `${stat.color}1a` }}
              >
                {stat.icon}
              </div>
              <div>
                <div className="stat-value">{stat.value}</div>
                <div className="stat-title">{stat.title}</div>
              </div>
            </button>
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <section className="home-panel">
            <div className="home-panel-header">
              <div>
                <h3>Ocupação em tempo real</h3>
                <span className="home-panel-sub">
                  {recursos.ocupados} de {recursos.total} recursos em uso ({taxa}%)
                </span>
              </div>
              <Segmented options={opcoesFiltro} value={filtro} onChange={setFiltro} />
            </div>

            <Progress
              percent={taxa}
              showInfo={false}
              strokeColor={{ from: '#0b2149', to: '#14305c' }}
            />

            {ocupacaoFiltrada.length === 0 ? (
              <Empty description="Nenhum recurso nesta situação" />
            ) : (
              <div className="occupancy-grid">
                {ocupacaoFiltrada.map((r) => {
                  const detalhe = detalheDoRecurso(r);
                  return (
                    <article key={r.id} className={`occupancy-item ${SITUACOES[r.situacao].className}`}>
                      <div className="occupancy-cover">
                        <img src={capaDoRecurso(r)} alt="" loading="lazy" />
                        <span className="occupancy-type">
                          {ICONES_TIPO[r.tipo]} {NOMES_TIPO[r.tipo]}
                        </span>
                      </div>
                      <div className="occupancy-body">
                        <span className="occupancy-name" title={r.nome}>
                          {r.nome}
                        </span>
                        <span className="occupancy-state">
                          <i className="occupancy-dot" />
                          <span>{SITUACOES[r.situacao].texto(r)}</span>
                        </span>
                        {detalhe && (
                          <span className="occupancy-detail">
                            {detalhe.icone}
                            <span>{detalhe.texto}</span>
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </Col>

        <Col xs={24} xl={8}>
          <section className="home-panel">
            <div className="home-panel-header">
              <div>
                <h3>Agenda de hoje</h3>
                <span className="home-panel-sub">{dayjs().format('dddd, DD/MM')}</span>
              </div>
              {turnos.length > 0 && (
                <Segmented
                  size="small"
                  value={turnoAgenda}
                  onChange={setTurnoAgenda}
                  options={[
                    { label: 'Todos', value: 'TODOS' },
                    ...turnos.map((t) => ({ label: t.nome, value: t.id })),
                  ]}
                />
              )}
            </div>

            {agendaFiltrada.length === 0 ? (
              <Empty
                description={turnoFiltro ? 'Nenhuma reserva neste turno hoje' : 'Nenhuma reserva para hoje'}
              />
            ) : (
              <ul className="agenda">
                {agendaFiltrada.map((reserva) => {
                  const emAndamento = reserva.status === 'EM_ANDAMENTO';
                  const encerrada =
                    reserva.status === 'CONCLUIDA' ||
                    (reserva.status === 'APROVADA' && dayjs().isAfter(reserva.dataFim));
                  const selo = seloDaAgenda(reserva);
                  return (
                    <li
                      key={reserva.id}
                      className={`agenda-item${emAndamento ? ' is-now' : ''}${
                        encerrada ? ' is-past' : ''
                      }`}
                    >
                      <img
                        className="agenda-thumb"
                        src={capaDoRecurso(reserva.recurso)}
                        alt=""
                        loading="lazy"
                      />
                      <div className="agenda-info">
                        <span className="agenda-time">
                          {hora(reserva.dataInicio)} – {hora(reserva.dataFim)}
                        </span>
                        <span className="agenda-resource">
                          {ICONES_TIPO[reserva.recurso.tipo]} {reserva.recurso.nome}
                        </span>
                        <span className="agenda-user">{responsavelPela(reserva)}</span>
                        {selo && <span className="agenda-selo">{selo}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </Col>
      </Row>
    </div>
  );
}

export default Home;
