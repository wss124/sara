import { Router } from 'express';
import { autenticar, somenteAdmin } from '../middlewares/auth';
import {
  listar,
  alterarPerfil,
  meusDados,
  atualizarMeusDados,
  trocarSenha,
} from '../controllers/usuarioController';

const router = Router();

// Os próprios dados: qualquer usuário logado (página de Perfil)
router.get('/eu', autenticar, meusDados);
router.patch('/eu', autenticar, atualizarMeusDados);
router.patch('/eu/senha', autenticar, trocarSenha);

// Gestão de usuários é exclusiva do administrador
router.use(autenticar, somenteAdmin);

router.get('/', listar);
router.patch('/:id/perfil', alterarPerfil);

export { router as usuarioRoutes };
