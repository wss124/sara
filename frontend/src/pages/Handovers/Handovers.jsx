import { useEffect, useState } from 'react';
import { Button, Empty, Spin, Tooltip, message } from 'antd';
import {
  ExportOutlined,
  ImportOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  UserOutlined,
  PaperClipOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  InboxOutlined,
  WarningFilled,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { carregarMovimentacoes } from '../../services/solicitacaoService';
import DevolucaoModal from './DevolucaoModal';
import RetiradaModal from './RetiradaModal';
import ReservasAfetadasModal from '../../components/ReservasAfetadasModal';
import { responsavelPela, descreverAcessorios } from '../../utils/format';
import { capaDoRecurso } from '../../utils/recursoFoto';
import '../Requests/Requests.css';
import './Handovers.css';

// Mesmo valor padrão do backend (ANTECEDENCIA_RETIRADA_MIN)
const ANTECEDENCIA_RETIRADA_MIN = 60;
const INTERVALO_MS = 30_000;

// "14:00" quando é hoje; "19/11 14:00" quando é outro dia
function horario(data) {
  const d = dayjs(data);
  return d.isSame(dayjs(), 'day') ? d.format('HH:mm') : d.format('DD/MM HH:mm');
}

const CONDICOES = {
  OK: { texto: 'Devolvido em ordem', className: 'is-ok' },
  COM_DEFEITO: { texto: 'Com defeito', className: 'is-defeito' },
  INCOMPLETO: { texto: 'Incompleto', className: 'is-incompleto' },
};

// Card de uma reserva no balcão: horário, foto, quem, onde e o que acompanha
function CardReserva({ reserva: s, selos, detalhes, acao, destaque }) {
  return (
    <article className={`handover-card${destaque ? ` ${destaque}` : ''}`}>
      <div className="handover-time">
        <strong>{horario(s.dataInicio)}</strong>
        <span>até {horario(s.dataFim)}</span>
      </div>

      <img className="handover-thumb" src={capaDoRecurso(s.recurso)} alt="" loading="lazy" />

      <div className="handover-info">
        <div className="handover-title">
          <h3>{s.recurso.nome}</h3>
          {s.turno && <span className="handover-turno">{s.turno.nome}</span>}
          {selos}
        </div>
        <ul className="handover-lines">
          <li>
            <UserOutlined /> <span>{responsavelPela(s)}</span>
          </li>
          {s.recurso.localizacao && (
            <li>
              <EnvironmentOutlined /> <span>{s.recurso.localizacao}</span>
            </li>
          )}
          {s.acessorios?.length > 0 && (
            <li>
              <PaperClipOutlined />{' '}
              <span>Acompanha: {descreverAcessorios(s.acessorios, Boolean(s.retiradoEm))}</span>
            </li>
          )}
          {detalhes}
        </ul>
      </div>

      {acao && <div className="handover-action">{acao}</div>}
    </article>
  );
}

function Lista({ itens, vazio, renderizar }) {
  if (itens.length === 0) {
    return (
      <div className="handover-empty">
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={vazio} />
      </div>
    );
  }
  return <div className="handover-list">{itens.map(renderizar)}</div>;
}

// Aba inicial: atrasos primeiro; depois o que há para entregar
function abaInicial(dados) {
  if (dados.emUso.some((s) => s.atrasada)) return 'EM_USO';
  if (dados.aguardandoRetirada.length) return 'RETIRADA';
  if (dados.emUso.length) return 'EM_USO';
  return 'RETIRADA';
}

// Balcão do admin: entrega os recursos reservados e recebe as devoluções
function Handovers() {
  const [dados, setDados] = useState(null);
  const [atualizando, setAtualizando] = useState(false);
  const [aba, setAba] = useState(null);
  const [retirando, setRetirando] = useState(null);
  const [devolvendo, setDevolvendo] = useState(null);
  const [afetadas, setAfetadas] = useState(null);

  const carregar = () => {
    setAtualizando(true);
    return carregarMovimentacoes()
      .then(setDados)
      .catch((error) =>
        message.error(error.response?.data?.error || 'Erro ao carregar retiradas e devoluções.')
      )
      .finally(() => setAtualizando(false));
  };

  useEffect(() => {
    carregar();
    const timer = setInterval(carregar, INTERVALO_MS);
    return () => clearInterval(timer);
  }, []);

  if (!dados) {
    return (
      <div className="page-box">
        <Spin size="large" />
      </div>
    );
  }

  // Enquanto o admin não escolhe uma aba, abre na mais urgente
  const abaAtual = aba ?? abaInicial(dados);
  const atrasados = dados.emUso.filter((s) => s.atrasada).length;

  const abas = [
    {
      chave: 'RETIRADA',
      titulo: 'Aguardando retirada',
      sub: 'reservas de hoje a entregar',
      total: dados.aguardandoRetirada.length,
      icone: <ExportOutlined />,
      cor: '#b7862a',
    },
    {
      chave: 'EM_USO',
      titulo: 'Em uso',
      sub: atrasados ? `${atrasados} ${atrasados === 1 ? 'atrasado' : 'atrasados'}` : 'nenhum atraso',
      alerta: atrasados > 0,
      total: dados.emUso.length,
      icone: <ClockCircleOutlined />,
      cor: '#2b5797',
    },
    {
      chave: 'DEVOLVIDOS',
      titulo: 'Devolvidos hoje',
      sub: 'histórico do dia',
      total: dados.devolvidasHoje.length,
      icone: <CheckCircleOutlined />,
      cor: '#2f7d55',
    },
  ];

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Retiradas e devoluções</h1>
          <p>Registre a entrega dos recursos reservados e o retorno ao fim do uso.</p>
        </div>
        <Tooltip title="Atualiza sozinho a cada 30 segundos. Clique para atualizar agora.">
          <button type="button" className="handover-refresh" onClick={carregar}>
            <ReloadOutlined spin={atualizando} /> Atualizado às {dayjs(dados.geradoEm).format('HH:mm')}
          </button>
        </Tooltip>
      </header>

      <div className="handover-tabs" role="tablist">
        {abas.map((a) => (
          <button
            key={a.chave}
            type="button"
            role="tab"
            aria-selected={abaAtual === a.chave}
            className={`handover-tab${abaAtual === a.chave ? ' is-active' : ''}`}
            onClick={() => setAba(a.chave)}
          >
            <span className="handover-tab-icon" style={{ color: a.cor, background: `${a.cor}1a` }}>
              {a.icone}
            </span>
            <span className="handover-tab-text">
              <span className="handover-tab-title">{a.titulo}</span>
              <span className={`handover-tab-sub${a.alerta ? ' is-alert' : ''}`}>
                {a.alerta && <WarningFilled />} {a.sub}
              </span>
            </span>
            <span className="handover-tab-count">{a.total}</span>
          </button>
        ))}
      </div>

      {abaAtual === 'RETIRADA' && (
        <Lista
          itens={dados.aguardandoRetirada}
          vazio="Nenhuma retirada pendente hoje."
          renderizar={(s) => {
            const liberadaEm = dayjs(s.dataInicio).subtract(ANTECEDENCIA_RETIRADA_MIN, 'minute');
            const liberada = dayjs().isAfter(liberadaEm);
            return (
              <CardReserva
                key={s.id}
                reserva={s}
                selos={
                  liberada ? (
                    <span className="handover-selo is-pronto">Pronto para retirar</span>
                  ) : (
                    <span className="handover-selo">Liberada às {horario(liberadaEm)}</span>
                  )
                }
                acao={
                  <Button
                    type="primary"
                    icon={<ExportOutlined />}
                    className="page-primary-button"
                    disabled={!liberada}
                    onClick={() => setRetirando(s)}
                  >
                    Registrar retirada
                  </Button>
                }
              />
            );
          }}
        />
      )}

      {abaAtual === 'EM_USO' && (
        <Lista
          itens={dados.emUso}
          vazio="Nenhum recurso fora no momento."
          renderizar={(s) => (
            <CardReserva
              key={s.id}
              reserva={s}
              destaque={s.atrasada ? 'is-late' : ''}
              selos={
                s.atrasada && (
                  <span className="handover-selo is-atrasado">
                    <WarningFilled /> Atrasado desde {horario(s.dataFim)}
                  </span>
                )
              }
              detalhes={
                <>
                  <li>
                    <ExportOutlined />{' '}
                    <span>
                      Retirado às {horario(s.retiradoEm)}
                      {s.retiradaRegistradaPor && ` por ${s.retiradaRegistradaPor.nome}`}
                    </span>
                  </li>
                  {s.observacaoRetirada && (
                    <li className="handover-obs">Na entrega: {s.observacaoRetirada}</li>
                  )}
                </>
              }
              acao={
                <Button
                  type={s.atrasada ? 'primary' : 'default'}
                  danger={s.atrasada}
                  icon={<ImportOutlined />}
                  onClick={() => setDevolvendo(s)}
                >
                  Registrar devolução
                </Button>
              }
            />
          )}
        />
      )}

      {abaAtual === 'DEVOLVIDOS' && (
        <Lista
          itens={dados.devolvidasHoje}
          vazio="Nenhuma devolução registrada hoje."
          renderizar={(s) => {
            const condicao = CONDICOES[s.condicaoDevolucao] ?? CONDICOES.OK;
            return (
              <CardReserva
                key={s.id}
                reserva={s}
                destaque="is-done"
                selos={<span className={`handover-selo ${condicao.className}`}>{condicao.texto}</span>}
                detalhes={
                  <>
                    <li>
                      <InboxOutlined />{' '}
                      <span>
                        Retirado às {horario(s.retiradoEm)} · devolvido às {horario(s.devolvidoEm)}
                        {s.devolucaoRegistradaPor && ` (recebido por ${s.devolucaoRegistradaPor.nome})`}
                      </span>
                    </li>
                    {s.observacaoDevolucao && (
                      <li className="handover-obs">Na devolução: {s.observacaoDevolucao}</li>
                    )}
                  </>
                }
              />
            );
          }}
        />
      )}

      {retirando && (
        <RetiradaModal
          reserva={retirando}
          onClose={() => setRetirando(null)}
          onDone={() => {
            setRetirando(null);
            carregar();
          }}
        />
      )}
      {devolvendo && (
        <DevolucaoModal
          reserva={devolvendo}
          onClose={() => setDevolvendo(null)}
          onDone={(resultado) => {
            setDevolvendo(null);
            carregar();
            if (resultado.reservasAfetadas?.length) {
              setAfetadas({ recurso: resultado.recurso.nome, reservas: resultado.reservasAfetadas });
            }
          }}
        />
      )}
      {afetadas && (
        <ReservasAfetadasModal
          recurso={afetadas.recurso}
          reservas={afetadas.reservas}
          onClose={() => setAfetadas(null)}
        />
      )}
    </div>
  );
}

export default Handovers;
