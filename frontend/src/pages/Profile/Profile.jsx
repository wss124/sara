import { useEffect, useState } from 'react';
import { Button, Form, Input, Spin, message } from 'antd';
import { MailOutlined, CalendarOutlined, LockOutlined, SaveOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { carregarMeusDados, atualizarMeusDados, trocarSenha } from '../../services/usuarioService';
import './Profile.css';

const PERFIS = { ADMIN: 'Administrador', PROFESSOR: 'Professor' };

// "Maria Clara Souza" -> "MS"
function iniciais(nome = '') {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}

// Mantém o nome do menu e da saudação em dia sem precisar logar de novo
function atualizarSessao(usuario) {
  try {
    const atual = JSON.parse(localStorage.getItem('sara_user')) ?? {};
    localStorage.setItem('sara_user', JSON.stringify({ ...atual, nome: usuario.nome }));
  } catch {
    // sem sessão salva: nada a atualizar
  }
}

function erroDaApi(error, padrao) {
  return error.response?.data?.error || padrao;
}

function Profile() {
  const [usuario, setUsuario] = useState(null);
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [salvandoSenha, setSalvandoSenha] = useState(false);
  const [formDados] = Form.useForm();
  const [formSenha] = Form.useForm();

  useEffect(() => {
    carregarMeusDados()
      .then((dados) => {
        setUsuario(dados);
        formDados.setFieldsValue({ nome: dados.nome });
      })
      .catch((error) => message.error(erroDaApi(error, 'Erro ao carregar o perfil.')));
  }, [formDados]);

  // onFinish só é chamado com o formulário válido
  const salvarDados = async (valores) => {
    setSalvandoDados(true);
    try {
      const atualizado = await atualizarMeusDados({ nome: valores.nome });
      setUsuario(atualizado);
      atualizarSessao(atualizado);
      message.success('Dados atualizados.');
    } catch (error) {
      message.error(erroDaApi(error, 'Erro ao salvar os dados.'));
    } finally {
      setSalvandoDados(false);
    }
  };

  const salvarSenha = async (valores) => {
    setSalvandoSenha(true);
    try {
      await trocarSenha(valores.senhaAtual, valores.novaSenha);
      formSenha.resetFields();
      message.success('Senha alterada.');
    } catch (error) {
      message.error(erroDaApi(error, 'Erro ao trocar a senha.'));
    } finally {
      setSalvandoSenha(false);
    }
  };

  if (!usuario) {
    return (
      <div className="page-box">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Meu perfil</h1>
          <p>Seus dados de acesso ao SARA.</p>
        </div>
      </header>

      <div className="perfil">
        <aside className="perfil-cartao">
          <div className="perfil-avatar" aria-hidden="true">
            {iniciais(usuario.nome)}
          </div>
          <h2>{usuario.nome}</h2>
          <span className={`perfil-papel is-${usuario.perfil.toLowerCase()}`}>
            {PERFIS[usuario.perfil]}
          </span>
          <ul className="perfil-info">
            <li>
              <MailOutlined /> <span>{usuario.email}</span>
            </li>
            <li>
              <CalendarOutlined /> <span>Desde {dayjs(usuario.criadoEm).format('DD/MM/YYYY')}</span>
            </li>
          </ul>
        </aside>

        <div className="perfil-forms">
          <section className="perfil-secao">
            <h3>Dados pessoais</h3>
            <p>O e-mail institucional identifica sua conta e não pode ser alterado.</p>
            <Form form={formDados} layout="vertical" requiredMark={false} onFinish={salvarDados}>
              <Form.Item
                label="Nome completo"
                name="nome"
                rules={[
                  { required: true, whitespace: true, message: 'Informe seu nome.' },
                  { min: 3, message: 'Informe o nome completo.' },
                  { max: 100, message: 'Máximo de 100 caracteres.' },
                ]}
              >
                <Input />
              </Form.Item>
              <Form.Item label="E-mail">
                <Input value={usuario.email} disabled />
              </Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                className="page-primary-button"
                loading={salvandoDados}
              >
                Salvar dados
              </Button>
            </Form>
          </section>

          <section className="perfil-secao">
            <h3>Alterar senha</h3>
            <p>Use pelo menos 6 caracteres.</p>
            <Form form={formSenha} layout="vertical" requiredMark={false} onFinish={salvarSenha}>
              <Form.Item
                label="Senha atual"
                name="senhaAtual"
                rules={[{ required: true, message: 'Informe a senha atual.' }]}
              >
                <Input.Password autoComplete="current-password" />
              </Form.Item>
              <div className="perfil-duas-colunas">
                <Form.Item
                  label="Nova senha"
                  name="novaSenha"
                  rules={[
                    { required: true, message: 'Informe a nova senha.' },
                    { min: 6, message: 'Mínimo de 6 caracteres.' },
                  ]}
                >
                  <Input.Password autoComplete="new-password" />
                </Form.Item>
                <Form.Item
                  label="Confirmar nova senha"
                  name="confirmacao"
                  dependencies={['novaSenha']}
                  rules={[
                    { required: true, message: 'Repita a nova senha.' },
                    ({ getFieldValue }) => ({
                      validator: (_, valor) =>
                        !valor || valor === getFieldValue('novaSenha')
                          ? Promise.resolve()
                          : Promise.reject(new Error('As senhas não conferem.')),
                    }),
                  ]}
                >
                  <Input.Password autoComplete="new-password" />
                </Form.Item>
              </div>
              <Button htmlType="submit" icon={<LockOutlined />} loading={salvandoSenha}>
                Alterar senha
              </Button>
            </Form>
          </section>
        </div>
      </div>
    </div>
  );
}

export default Profile;
