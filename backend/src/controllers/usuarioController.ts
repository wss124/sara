import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';

type ReqComId = Request<{ id: string }>;

const PERFIS_VALIDOS = ['PROFESSOR', 'ADMIN'];

const camposPublicos = {
  id: true,
  nome: true,
  email: true,
  perfil: true,
  criadoEm: true,
} as const;

// Admin: lista os usuários (sem a senha), com filtro opcional por perfil
export async function listar(req: Request, res: Response) {
  const { perfil } = req.query;

  if (perfil && !PERFIS_VALIDOS.includes(String(perfil))) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }

  try {
    const usuarios = await prisma.usuario.findMany({
      where: perfil ? { perfil: perfil as 'PROFESSOR' | 'ADMIN' } : {},
      select: camposPublicos,
      orderBy: { nome: 'asc' },
    });

    return res.json(usuarios);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao listar usuários.' });
  }
}

// Admin: promove ou rebaixa um usuário. O novo perfil vale a partir do
// próximo login, porque o perfil atual viaja dentro do token JWT.
export async function alterarPerfil(req: ReqComId, res: Response) {
  const { id } = req.params;
  const { perfil } = req.body;

  if (!PERFIS_VALIDOS.includes(String(perfil))) {
    return res.status(400).json({ error: 'Informe um perfil válido: PROFESSOR ou ADMIN.' });
  }

  // Impede que o admin tire o próprio acesso e deixe o sistema sem administrador
  if (id === req.usuario!.id) {
    return res.status(409).json({ error: 'Você não pode alterar o seu próprio perfil.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { id } });

    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    const atualizado = await prisma.usuario.update({
      where: { id },
      data: { perfil: perfil as 'PROFESSOR' | 'ADMIN' },
      select: camposPublicos,
    });

    return res.json(atualizado);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao alterar perfil.' });
  }
}


// Qualquer usuário: os próprios dados (página de Perfil)
export async function meusDados(req: Request, res: Response) {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { id: req.usuario!.id },
      select: camposPublicos,
    });
    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    return res.json(usuario);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar o perfil.' });
  }
}

// Qualquer usuário: muda o próprio nome. E-mail e perfil não mudam por aqui.
export async function atualizarMeusDados(req: Request, res: Response) {
  const nome = String(req.body.nome ?? '').trim();

  if (nome.length < 3) {
    return res.status(400).json({ error: 'Informe o nome completo (mínimo de 3 letras).' });
  }
  if (nome.length > 100) {
    return res.status(400).json({ error: 'O nome pode ter no máximo 100 caracteres.' });
  }

  try {
    const usuario = await prisma.usuario.update({
      where: { id: req.usuario!.id },
      data: { nome },
      select: camposPublicos,
    });
    return res.json(usuario);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar o perfil.' });
  }
}

// Qualquer usuário: troca a própria senha confirmando a atual. A senha atual
// errada responde 400 (e não 401) para o front não encerrar a sessão.
export async function trocarSenha(req: Request, res: Response) {
  const { senhaAtual, novaSenha } = req.body;

  if (!senhaAtual || !novaSenha) {
    return res.status(400).json({ error: 'Informe a senha atual e a nova senha.' });
  }
  if (String(novaSenha).length < 6) {
    return res.status(400).json({ error: 'A nova senha deve ter no mínimo 6 caracteres.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { id: req.usuario!.id } });
    if (!usuario) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    if (!(await bcrypt.compare(String(senhaAtual), usuario.senha))) {
      return res.status(400).json({ error: 'A senha atual está incorreta.' });
    }
    if (await bcrypt.compare(String(novaSenha), usuario.senha)) {
      return res.status(400).json({ error: 'A nova senha deve ser diferente da atual.' });
    }

    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { senha: await bcrypt.hash(String(novaSenha), 10) },
    });
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao trocar a senha.' });
  }
}
