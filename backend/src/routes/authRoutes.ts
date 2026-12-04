import { Router } from 'express';
import { register, login, confirmarEmail, reenviarConfirmacao } from '../controllers/authController';
import { limiteDeCadastro, limiteDeLogin, limiteDeReenvio } from '../middlewares/limiteDeTentativas';

const router = Router();

router.post('/register', limiteDeCadastro, register);
router.post('/login', limiteDeLogin, login);
router.post('/confirmar-email', confirmarEmail);
router.post('/reenviar-confirmacao', limiteDeReenvio, reenviarConfirmacao);

export { router as authRoutes };