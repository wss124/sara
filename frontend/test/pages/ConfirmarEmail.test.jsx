import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConfirmarEmail from '../../src/pages/ConfirmarEmail/ConfirmarEmail';
import Register from '../../src/pages/Register/Register';
import { confirmarEmail, reenviarConfirmacao, registerRequest } from '../../src/services/authService';

vi.mock('../../src/services/authService', () => ({
  confirmarEmail: vi.fn(),
  reenviarConfirmacao: vi.fn(),
  registerRequest: vi.fn(),
}));

function abrir(caminho) {
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/confirmar-email" element={<ConfirmarEmail />} />
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<p>tela de login</p>} />
      </Routes>
    </MemoryRouter>
  );
  return userEvent.setup();
}

const erro = (texto, codigo) =>
  Object.assign(new Error(texto), { response: { data: { error: texto, codigo } } });

describe('confirmação de e-mail', () => {
  beforeEach(() => vi.clearAllMocks());

  it('confirma pelo link e leva ao login', async () => {
    confirmarEmail.mockResolvedValue({ message: 'ok' });
    const user = abrir('/confirmar-email?token=abc123');

    expect(await screen.findByText('E-mail confirmado!')).toBeInTheDocument();
    expect(confirmarEmail).toHaveBeenCalledTimes(1);
    expect(confirmarEmail).toHaveBeenCalledWith('abc123');

    await user.click(screen.getByRole('button', { name: 'Ir para o login' }));
    expect(screen.getByText('tela de login')).toBeInTheDocument();
  });

  it('link vencido mostra o motivo e permite pedir outro', async () => {
    confirmarEmail.mockImplementation(async () => {
      throw erro('Este link expirou.', 'LINK_EXPIRADO');
    });
    reenviarConfirmacao.mockResolvedValue({ message: 'Enviamos um novo link.' });
    const user = abrir('/confirmar-email?token=velho');

    expect(await screen.findByText(/Este link expirou\./)).toBeInTheDocument();
    const reenviar = screen.getByRole('button', { name: /Reenviar link/ });
    expect(reenviar).toBeDisabled();

    await user.type(screen.getByPlaceholderText('seunome@prp.uespi.br'), 'ana@prp.uespi.br');
    await user.click(reenviar);

    await waitFor(() => expect(reenviarConfirmacao).toHaveBeenCalledWith('ana@prp.uespi.br'));
  });

  it('sem token na URL nem chama a API', async () => {
    abrir('/confirmar-email');

    expect(await screen.findByText('Não conseguimos confirmar')).toBeInTheDocument();
    expect(confirmarEmail).not.toHaveBeenCalled();
  });

  it('o cadastro termina pedindo para confirmar o e-mail', async () => {
    registerRequest.mockResolvedValue({ email: 'ana@prp.uespi.br', confirmacaoPendente: true });
    const user = abrir('/register');

    await user.type(screen.getByPlaceholderText('Nome completo'), 'Ana Souza');
    await user.type(screen.getByPlaceholderText('seunome@prp.uespi.br'), 'ana@prp.uespi.br');
    await user.type(screen.getByPlaceholderText('Senha'), '123456');
    await user.type(screen.getByPlaceholderText('Confirmar senha'), '123456');
    await user.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('Confirme seu e-mail')).toBeInTheDocument();
    expect(screen.getByText('ana@prp.uespi.br')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reenviar link/ })).toBeEnabled();
  });
});
