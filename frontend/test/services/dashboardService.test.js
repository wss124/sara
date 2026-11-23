import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import api from '../../src/services/api';
import { ouvirAtualizacoes, ESPERA_RECONEXAO_MS } from '../../src/services/dashboardService';

// EventSource falso: guarda a URL e deixa o teste disparar os eventos
class EventSourceFalso {
  static todas = [];

  static get ultima() {
    return EventSourceFalso.todas.at(-1);
  }

  constructor(url) {
    this.url = url;
    this.ouvintes = {};
    this.fechada = false;
    EventSourceFalso.todas.push(this);
  }

  addEventListener(tipo, fn) {
    this.ouvintes[tipo] = fn;
  }

  emitir(tipo) {
    this.ouvintes[tipo]?.({ type: tipo });
  }

  close() {
    this.fechada = true;
  }
}

// Abre o canal e espera o EventSource ser criado (o ticket é pedido antes)
async function abrir(aoMudar = vi.fn(), aoMudarConexao = vi.fn()) {
  const antes = EventSourceFalso.todas.length;
  const fechar = ouvirAtualizacoes(aoMudar, aoMudarConexao);
  await waitFor(() => expect(EventSourceFalso.todas.length).toBe(antes + 1));
  return { fechar, fonte: EventSourceFalso.ultima, aoMudar, aoMudarConexao };
}

describe('ouvirAtualizacoes', () => {
  let ticket;

  beforeEach(() => {
    EventSourceFalso.todas = [];
    vi.stubGlobal('EventSource', EventSourceFalso);
    let n = 0;
    ticket = vi.spyOn(api, 'get').mockImplementation(async () => ({ data: { ticket: `t ${++n}` } }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('pede um ticket e abre o canal com ele na URL, sem o token de login', async () => {
    localStorage.setItem('sara_token', 'token-de-login');

    const { fonte } = await abrir();

    expect(ticket).toHaveBeenCalledWith('/dashboard/eventos/ticket');
    expect(fonte.url).toBe('http://localhost:3333/dashboard/eventos?ticket=t%201');
    expect(fonte.url).not.toContain('token-de-login');
  });

  it('avisa a cada atualização do servidor', async () => {
    const { fonte, aoMudar } = await abrir();

    fonte.emitir('atualizacao');
    fonte.emitir('atualizacao');
    expect(aoMudar).toHaveBeenCalledTimes(2);
  });

  it('informa quando a conexão abre e quando cai', async () => {
    const { fonte, aoMudarConexao } = await abrir();

    fonte.onopen();
    expect(aoMudarConexao).toHaveBeenLastCalledWith(true);
    fonte.onerror();
    expect(aoMudarConexao).toHaveBeenLastCalledWith(false);
  });

  it('depois de uma queda reabre o canal com um ticket novo', async () => {
    const { fonte } = await abrir();
    vi.useFakeTimers();

    fonte.onerror();
    expect(fonte.fechada).toBe(true);
    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO_MS);

    expect(EventSourceFalso.todas).toHaveLength(2);
    expect(EventSourceFalso.ultima.url).toContain('ticket=t%202');
  });

  it('tenta de novo se não conseguir o ticket', async () => {
    ticket.mockRejectedValueOnce(new Error('rede'));
    vi.useFakeTimers();
    const aoMudarConexao = vi.fn();

    ouvirAtualizacoes(vi.fn(), aoMudarConexao);
    await vi.advanceTimersByTimeAsync(0);
    expect(aoMudarConexao).toHaveBeenCalledWith(false);
    expect(EventSourceFalso.todas).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO_MS);
    expect(EventSourceFalso.todas).toHaveLength(1);
  });

  it('devolve a função que fecha o canal e para as reconexões', async () => {
    const { fechar, fonte } = await abrir();
    vi.useFakeTimers();

    fonte.onerror();
    fechar();
    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO_MS * 2);

    expect(fonte.fechada).toBe(true);
    expect(EventSourceFalso.todas).toHaveLength(1);
  });
});
