import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../lib/jwt';

interface UsuarioToken {
  id: string;
  perfil: 'PROFESSOR' | 'ADMIN';
  // Presente só nos tickets do canal em tempo real (ver emitirTicketDeEventos)
  escopo?: 'eventos';
}

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioToken;
    }
  }
}

export function autenticar(req: Request, res: Response, next: NextFunction) {
  const [tipo, token] = req.headers.authorization?.split(' ') ?? [];

  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Token não informado.' });
  }

  try {
    const usuario = jwt.verify(token, JWT_SECRET) as UsuarioToken;
    // Ticket do canal em tempo real não vale como login nas outras rotas
    if (usuario.escopo) {
      return res.status(401).json({ error: 'Token inválido ou expirado.' });
    }
    req.usuario = usuario;
    return next();
  } catch {
    return res.status(401).json({ error: 'Token inválido ou expirado.' });
  }
}

// O EventSource do navegador não envia cabeçalhos, então a credencial do canal
// em tempo real vai na URL. Para o token de login (válido por horas) não
// aparecer em logs, a URL leva um ticket que só serve para abrir o canal e
// expira em 1 minuto. A conexão aberta continua valendo depois disso.
const VALIDADE_TICKET_S = 60;

export function emitirTicketDeEventos(req: Request, res: Response) {
  const { id, perfil } = req.usuario!;
  const ticket = jwt.sign({ id, perfil, escopo: 'eventos' }, JWT_SECRET, {
    expiresIn: VALIDADE_TICKET_S,
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ ticket, expiraEm: VALIDADE_TICKET_S });
}

export function autenticarTicketDeEventos(req: Request, res: Response, next: NextFunction) {
  const ticket = req.query.ticket;
  if (typeof ticket !== 'string') {
    return res.status(401).json({ error: 'Ticket não informado.' });
  }
  try {
    const usuario = jwt.verify(ticket, JWT_SECRET) as UsuarioToken;
    if (usuario.escopo !== 'eventos') {
      return res.status(401).json({ error: 'Ticket inválido.' });
    }
    req.usuario = usuario;
    return next();
  } catch {
    return res.status(401).json({ error: 'Ticket inválido ou expirado.' });
  }
}

export function somenteAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.usuario?.perfil !== 'ADMIN') {
    return res.status(403).json({ error: 'Acesso restrito a administradores.' });
  }

  return next();
}
