import { Router } from 'express';
import { register, login } from '../controllers/authController';
import { limiteDeCadastro, limiteDeLogin } from '../middlewares/limiteDeTentativas';

const router = Router();

router.post('/register', limiteDeCadastro, register);
router.post('/login', limiteDeLogin, login);

export { router as authRoutes };