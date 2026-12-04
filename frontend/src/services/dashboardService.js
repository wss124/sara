import api from './api';

export async function carregarDashboard() {
  const response = await api.get('/dashboard');
  return response.data;
}

// Espera antes de tentar reabrir o canal depois de uma queda
export const ESPERA_RECONEXAO_MS = 5000;

// Abre o canal de avisos em tempo real (Server-Sent Events). aoMudar é
// chamado a cada alteração no sistema; aoMudarConexao recebe true/false
// conforme a conexão está aberta. Devolve a função que fecha o canal.
//
// O EventSource não envia cabeçalhos, então a URL leva um ticket de 1 minuto
// pedido à API (e não o token de login). Como o ticket vence, a reconexão
// automática do navegador não serve: a cada queda o canal é fechado e reaberto
// com um ticket novo.
export function ouvirAtualizacoes(aoMudar, aoMudarConexao) {
  let fonte = null;
  let espera = null;
  let encerrado = false;

  const agendarReconexao = () => {
    if (!encerrado) espera = setTimeout(abrir, ESPERA_RECONEXAO_MS);
  };

  async function abrir() {
    try {
      const { data } = await api.get('/dashboard/eventos/ticket');
      if (encerrado) return;
      fonte = new EventSource(
        `${api.defaults.baseURL}/dashboard/eventos?ticket=${encodeURIComponent(data.ticket)}`
      );
      fonte.addEventListener('atualizacao', aoMudar);
      fonte.onopen = () => aoMudarConexao(true);
      fonte.onerror = () => {
        aoMudarConexao(false);
        fonte.close();
        agendarReconexao();
      };
    } catch {
      aoMudarConexao(false);
      agendarReconexao();
    }
  }

  abrir();

  return () => {
    encerrado = true;
    clearTimeout(espera);
    fonte?.close();
  };
}
