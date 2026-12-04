import { useEffect, useState } from 'react';
import { Button, message } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { reenviarConfirmacao } from '../services/authService';

// Espera entre um reenvio e outro, para não lotar a caixa de entrada
const ESPERA_S = 60;

// Botão "Reenviar link" usado no cadastro, no login e na confirmação
function ReenviarConfirmacao({ email, disabled = false, ...props }) {
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return undefined;
    const timer = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [espera]);

  const reenviar = async () => {
    setEnviando(true);
    try {
      const { message: texto } = await reenviarConfirmacao(email);
      message.success(texto);
      setEspera(ESPERA_S);
    } catch (error) {
      message.error(error.response?.data?.error || 'Erro ao reenviar o link.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Button
      {...props}
      icon={<MailOutlined />}
      loading={enviando}
      disabled={disabled || espera > 0}
      onClick={reenviar}
    >
      {espera > 0 ? `Reenviar link (${espera}s)` : 'Reenviar link'}
    </Button>
  );
}

export default ReenviarConfirmacao;
