import { Router } from 'express';
import { autenticar, autenticarTicketDeEventos, emitirTicketDeEventos } from '../middlewares/auth';
import { resumo } from '../controllers/dashboardController';
import { inscrever } from '../lib/eventos';

const router = Router();

// Avisos em tempo real para o dashboard (Server-Sent Events). O front pede um
// ticket curto com o login normal e abre o canal com ele na URL.
router.get('/eventos/ticket', autenticar, emitirTicketDeEventos);
router.get('/eventos', autenticarTicketDeEventos, (req, res) => inscrever(res));

router.get('/', autenticar, resumo);

export { router as dashboardRoutes };
