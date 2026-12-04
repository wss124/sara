import { Request, Response, NextFunction } from 'express';

// Limite de tentativas em memória (o SARA roda em uma única instância).
// Cada chave guarda quantas tentativas contaram e quando a janela começou.
type Registro = { tentativas: number; inicio: number };

const limitadores: Map<string, Registro>[] = [];

interface Opcoes {
  maximo: number;
  janelaMs: number;
  mensagem: string;
  // Monta a chave a partir da requisição (ex.: IP + e-mail)
  chave: (req: Request) => string;
  // Decide, pelo status da resposta, se a tentativa conta. Padrão: todas.
  conta?: (status: number) => boolean;
  // Status que zeram a contagem (ex.: login certo)
  zeraCom?: (status: number) => boolean;
}

export function limitarTentativas({ maximo, janelaMs, mensagem, chave, conta, zeraCom }: Opcoes) {
  const registros = new Map<string, Registro>();
  limitadores.push(registros);

  return (req: Request, res: Response, next: NextFunction) => {
    const k = chave(req);
    const agora = Date.now();
    let registro = registros.get(k);
    if (registro && agora - registro.inicio >= janelaMs) {
      registros.delete(k);
      registro = undefined;
    }

    if (registro && registro.tentativas >= maximo) {
      const segundos = Math.ceil((registro.inicio + janelaMs - agora) / 1000);
      res.setHeader('Retry-After', String(segundos));
      return res.status(429).json({
        error: `${mensagem} Tente de novo em ${Math.ceil(segundos / 60)} minuto(s).`,
      });
    }

    res.on('finish', () => {
      if (zeraCom?.(res.statusCode)) {
        registros.delete(k);
        return;
      }
      if (conta && !conta(res.statusCode)) return;
      const atual = registros.get(k) ?? { tentativas: 0, inicio: Date.now() };
      atual.tentativas += 1;
      registros.set(k, atual);
    });
    return next();
  };
}

// Usado pelos testes para começar cada caso do zero
export function zerarLimites() {
  limitadores.forEach((r) => r.clear());
}

const MINUTO = 60_000;
const email = (req: Request) => String(req.body?.email ?? '').trim().toLowerCase();

// Login: até 10 senhas erradas por e-mail e IP em 15 minutos; acertar zera
export const limiteDeLogin = limitarTentativas({
  maximo: Number(process.env.LIMITE_LOGIN ?? 10),
  janelaMs: 15 * MINUTO,
  mensagem: 'Muitas tentativas de login sem sucesso.',
  chave: (req) => `${req.ip}|${email(req)}`,
  conta: (status) => status === 401,
  zeraCom: (status) => status === 200,
});

// Cadastro: até 5 contas criadas por IP em 1 hora
export const limiteDeCadastro = limitarTentativas({
  maximo: Number(process.env.LIMITE_CADASTRO ?? 5),
  janelaMs: 60 * MINUTO,
  mensagem: 'Muitos cadastros feitos a partir desta rede.',
  chave: (req) => String(req.ip),
  conta: (status) => status === 201,
});

// Reenvio do link de confirmação: até 5 por IP em 1 hora
export const limiteDeReenvio = limitarTentativas({
  maximo: 5,
  janelaMs: 60 * MINUTO,
  mensagem: 'Muitos pedidos de reenvio.',
  chave: (req) => String(req.ip),
});
