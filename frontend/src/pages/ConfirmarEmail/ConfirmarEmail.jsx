import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Form, Input, Result, Spin } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { confirmarEmail } from '../../services/authService';
import ReenviarConfirmacao from '../../components/ReenviarConfirmacao';
import '../Login/Login.css';

// Página aberta pelo link do e-mail: /confirmar-email?token=...
export default function ConfirmarEmail() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [estado, setEstado] = useState(token ? 'CONFIRMANDO' : 'ERRO');
  const [erro, setErro] = useState('Link de confirmação inválido.');
  const [email, setEmail] = useState('');
  // O link só vale uma vez: evita a segunda chamada do StrictMode em desenvolvimento
  const enviado = useRef(false);

  useEffect(() => {
    if (!token || enviado.current) return;
    enviado.current = true;
    confirmarEmail(token)
      .then(() => setEstado('OK'))
      .catch((error) => {
        setErro(error.response?.data?.error || 'Não foi possível confirmar o e-mail.');
        setEstado('ERRO');
      });
  }, [token]);

  return (
    <div className="login-container">
      <div className="login-box login-box-simples">
        {estado === 'CONFIRMANDO' && (
          <Result icon={<Spin size="large" />} title="Confirmando seu e-mail..." />
        )}

        {estado === 'OK' && (
          <Result
            status="success"
            title="E-mail confirmado!"
            subTitle="Sua conta está ativa. Você já pode entrar no SARA."
            extra={
              <Link to="/login">
                <Button type="primary" size="large" className="login-button">
                  Ir para o login
                </Button>
              </Link>
            }
          />
        )}

        {estado === 'ERRO' && (
          <Result
            status="warning"
            title="Não conseguimos confirmar"
            subTitle={`${erro} Informe seu e-mail para receber um link novo.`}
            extra={
              <div className="confirmacao-reenvio">
                <Form.Item style={{ marginBottom: 12 }}>
                  <Input
                    size="large"
                    prefix={<MailOutlined />}
                    placeholder="seunome@prp.uespi.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Form.Item>
                <ReenviarConfirmacao email={email.trim()} disabled={!email.trim()} size="large" block />
                <p className="login-register">
                  <Link to="/login">Voltar para o login</Link>
                </p>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
