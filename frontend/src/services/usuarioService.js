import api from './api';

export async function listarUsuarios(perfil) {
  const response = await api.get('/usuarios', { params: perfil ? { perfil } : {} });
  return response.data;
}

export async function alterarPerfil(id, perfil) {
  const response = await api.patch(`/usuarios/${id}/perfil`, { perfil });
  return response.data;
}

// Perfil do próprio usuário
export async function carregarMeusDados() {
  const response = await api.get('/usuarios/eu');
  return response.data;
}

export async function atualizarMeusDados(dados) {
  const response = await api.patch('/usuarios/eu', dados);
  return response.data;
}

export async function trocarSenha(senhaAtual, novaSenha) {
  await api.patch('/usuarios/eu/senha', { senhaAtual, novaSenha });
}
