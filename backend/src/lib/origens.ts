import { CorsOptions } from 'cors';

// Origens que podem chamar a API pelo navegador: o endereço do frontend
// (APP_URL) e, se preciso, outras em CORS_ORIGENS separadas por vírgula
export function origensPermitidas() {
  const lista = [process.env.APP_URL || 'http://localhost:5173', ...(process.env.CORS_ORIGENS ?? '').split(',')];
  return [...new Set(lista.map((o) => o.trim().replace(/\/$/, '')).filter(Boolean))];
}

export function opcoesDeCors(): CorsOptions {
  const permitidas = origensPermitidas();
  return {
    // Sem cabeçalho Origin (curl, testes, app no mesmo domínio) não há o que
    // checar; origem fora da lista fica sem os cabeçalhos CORS e o navegador
    // bloqueia a resposta
    origin: (origem, callback) => callback(null, !origem || permitidas.includes(origem)),
  };
}
