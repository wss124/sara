import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { JWT_SECRET } from '../lib/jwt';
import { DOMINIOS_PERMITIDOS, emailInstitucional } from '../lib/dominios';
import { novoTokenDeConfirmacao, hashDoToken, VALIDADE_CONFIRMACAO_HORAS } from '../lib/confirmacaoEmail';
import * as notificar from '../emails/notificacoes';

export async function register(req: Request, res: Response) {
  // O perfil não vem do corpo: todo cadastro público nasce como PROFESSOR e só
  // um administrador pode promover a conta a ADMIN (rota /usuarios/:id/perfil).
  const { nome, senha } = req.body;
  const email = String(req.body.email ?? '').trim().toLowerCase();

  if (!nome?.trim() || !email || !senha) {
    return res.status(400).json({ error: 'Nome, e-mail e senha são obrigatórios.' });
  }
  if (!emailInstitucional(email)) {
    return res.status(400).json({
      error: `Use seu e-mail institucional (${DOMINIOS_PERMITIDOS.map((d) => '@' + d).join(' ou ')}).`,
    });
  }
  if (String(senha).length < 6) {
    return res.status(400).json({ error: 'A senha deve ter no mínimo 6 caracteres.' });
  }

  try {
    const usuarioExistente = await prisma.usuario.findUnique({ where: { email } });

    if (usuarioExistente) {
      return res.status(409).json({ error: 'Já existe um usuário com esse e-mail.' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);
    const confirmacao = novoTokenDeConfirmacao();

    const usuario = await prisma.usuario.create({
      data: {
        nome: nome.trim(),
        email,
        senha: senhaHash,
        tokenConfirmacaoHash: confirmacao.hash,
        tokenConfirmacaoExpiraEm: confirmacao.expiraEm,
      },
    });

    // A conta só entra depois de clicar no link enviado para o e-mail
    notificar.confirmacaoDeEmail(usuario, confirmacao.token, VALIDADE_CONFIRMACAO_HORAS);

    return res.status(201).json({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      perfil: usuario.perfil,
      confirmacaoPendente: true,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao criar usuário.' });
  }
}

export async function login(req: Request, res: Response) {
  const { senha } = req.body;
  const email = String(req.body.email ?? '').trim().toLowerCase();

  if (!email || !senha) {
    return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { email } });

    if (!usuario) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha);

    if (!senhaValida) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    // Só depois da senha certa, para não revelar quais e-mails têm conta
    if (!usuario.emailConfirmadoEm) {
      return res.status(403).json({
        error: 'Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada.',
        codigo: 'EMAIL_NAO_CONFIRMADO',
      });
    }

    const token = jwt.sign(
      { id: usuario.id, perfil: usuario.perfil },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.json({
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao autenticar.' });
  }
}

// Confirma o e-mail pelo token do link enviado no cadastro
export async function confirmarEmail(req: Request, res: Response) {
  const token = String(req.body?.token ?? '');
  if (!token) {
    return res.status(400).json({ error: 'Link de confirmação inválido.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({
      where: { tokenConfirmacaoHash: hashDoToken(token) },
    });
    if (!usuario) {
      return res.status(400).json({
        error: 'Este link é inválido ou já foi usado.',
        codigo: 'LINK_INVALIDO',
      });
    }
    if (!usuario.tokenConfirmacaoExpiraEm || usuario.tokenConfirmacaoExpiraEm < new Date()) {
      return res.status(400).json({
        error: 'Este link expirou. Peça um novo link de confirmação.',
        codigo: 'LINK_EXPIRADO',
      });
    }

    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { emailConfirmadoEm: new Date(), tokenConfirmacaoHash: null, tokenConfirmacaoExpiraEm: null },
    });
    return res.json({ message: 'E-mail confirmado. Você já pode entrar no SARA.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao confirmar o e-mail.' });
  }
}

// Reenvia o link de confirmação. A resposta é sempre a mesma, exista ou não a
// conta, para não revelar quais e-mails estão cadastrados.
export async function reenviarConfirmacao(req: Request, res: Response) {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const resposta = {
    message: 'Se houver uma conta aguardando confirmação com este e-mail, enviamos um novo link.',
  };
  if (!email) {
    return res.status(400).json({ error: 'Informe o e-mail.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { email } });
    if (usuario && !usuario.emailConfirmadoEm) {
      const confirmacao = novoTokenDeConfirmacao();
      await prisma.usuario.update({
        where: { id: usuario.id },
        data: {
          tokenConfirmacaoHash: confirmacao.hash,
          tokenConfirmacaoExpiraEm: confirmacao.expiraEm,
        },
      });
      notificar.confirmacaoDeEmail(usuario, confirmacao.token, VALIDADE_CONFIRMACAO_HORAS);
    }
    return res.json(resposta);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao reenviar a confirmação.' });
  }
}
