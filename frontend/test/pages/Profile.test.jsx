import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Profile from '../../src/pages/Profile/Profile';
import { carregarMeusDados, atualizarMeusDados, trocarSenha } from '../../src/services/usuarioService';

vi.mock('../../src/services/usuarioService', () => ({
  carregarMeusDados: vi.fn(),
  atualizarMeusDados: vi.fn(),
  trocarSenha: vi.fn(),
}));

const ANA = {
  id: 'u1',
  nome: 'Ana Souza',
  email: 'ana@ifpe.edu.br',
  perfil: 'PROFESSOR',
  criadoEm: '2026-03-10T12:00:00Z',
};

describe('Meu perfil', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    carregarMeusDados.mockResolvedValue(ANA);
    localStorage.setItem('sara_user', JSON.stringify({ nome: 'Ana Souza', perfil: 'PROFESSOR' }));
  });

  it('mostra os dados do usuário', async () => {
    render(<Profile />);

    expect(await screen.findByRole('heading', { name: 'Ana Souza' })).toBeInTheDocument();
    expect(screen.getByText('AS')).toBeInTheDocument();
    expect(screen.getByText('Professor')).toBeInTheDocument();
    expect(screen.getByText('Desde 10/03/2026')).toBeInTheDocument();
    expect(screen.getByDisplayValue('ana@ifpe.edu.br')).toBeDisabled();
  });

  it('salva o novo nome e atualiza a sessão', async () => {
    atualizarMeusDados.mockResolvedValue({ ...ANA, nome: 'Ana Clara Souza' });
    render(<Profile />);
    const user = userEvent.setup();

    const nome = await screen.findByLabelText('Nome completo');
    await user.clear(nome);
    await user.type(nome, 'Ana Clara Souza');
    await user.click(screen.getByRole('button', { name: /Salvar dados/ }));

    await waitFor(() => expect(atualizarMeusDados).toHaveBeenCalledWith({ nome: 'Ana Clara Souza' }));
    expect(await screen.findByRole('heading', { name: 'Ana Clara Souza' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('sara_user')).nome).toBe('Ana Clara Souza');
  });

  it('confere a confirmação antes de trocar a senha', async () => {
    trocarSenha.mockResolvedValue();
    render(<Profile />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Senha atual'), 'antiga123');
    await user.type(screen.getByLabelText('Nova senha'), 'nova12345');
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'outra999');
    await user.click(screen.getByRole('button', { name: /Alterar senha/ }));

    expect(await screen.findByText('As senhas não conferem.')).toBeInTheDocument();
    expect(trocarSenha).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Confirmar nova senha'));
    await user.type(screen.getByLabelText('Confirmar nova senha'), 'nova12345');
    await user.click(screen.getByRole('button', { name: /Alterar senha/ }));

    await waitFor(() => expect(trocarSenha).toHaveBeenCalledWith('antiga123', 'nova12345'));
  });
});
