import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ouvirAtualizacoes } from '../../src/services/dashboardService';

// EventSource falso: guarda a URL e deixa o teste disparar os eventos
class EventSourceFalso {
  static ultima = null;

  constructor(url) {
    this.url = url;
    this.ouvintes = {};
    this.fechada = false;
    EventSourceFalso.ultima = this;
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

describe('ouvirAtualizacoes', () => {
  beforeEach(() => vi.stubGlobal('EventSource', EventSourceFalso));
  afterEach(() => vi.unstubAllGlobals());

  it('abre o canal de eventos com o token na URL', () => {
    localStorage.setItem('sara_token', 'a b+c');
    ouvirAtualizacoes(vi.fn(), vi.fn());
    expect(EventSourceFalso.ultima.url).toBe(
      'http://localhost:3333/dashboard/eventos?token=a%20b%2Bc'
    );
  });

  it('avisa a cada atualização do servidor', () => {
    const aoMudar = vi.fn();
    ouvirAtualizacoes(aoMudar, vi.fn());

    EventSourceFalso.ultima.emitir('atualizacao');
    EventSourceFalso.ultima.emitir('atualizacao');
    expect(aoMudar).toHaveBeenCalledTimes(2);
  });

  it('informa quando a conexão abre e quando cai', () => {
    const aoMudarConexao = vi.fn();
    ouvirAtualizacoes(vi.fn(), aoMudarConexao);
    const fonte = EventSourceFalso.ultima;

    fonte.onopen();
    expect(aoMudarConexao).toHaveBeenLastCalledWith(true);
    fonte.onerror();
    expect(aoMudarConexao).toHaveBeenLastCalledWith(false);
  });

  it('devolve a função que fecha o canal', () => {
    const fechar = ouvirAtualizacoes(vi.fn(), vi.fn());
    expect(EventSourceFalso.ultima.fechada).toBe(false);
    fechar();
    expect(EventSourceFalso.ultima.fechada).toBe(true);
  });
});
