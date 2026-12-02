const nodemailer = require('nodemailer');
const path = require('path');

async function enviarCodigo(email, codigo, recuperacao = false) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error('SMTP não configurado.');
    }
    const transporte = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS.replace(/\s/g, '')
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000
    });
    await transporte.sendMail({
        from: `LIVROZ <${process.env.SMTP_USER}>`,
        to: email,
        subject: recuperacao ? 'LIVROZ — Recupere sua senha' : 'LIVROZ — Confirme seu cadastro',
        attachments: [{
            filename: 'aguas-vivas-email.jpg',
            path: path.join(__dirname, '..', 'assets', 'aguas-vivas-email.jpg'),
            cid: 'oceano-livroz@livroz',
            contentType: 'image/jpeg',
            contentDisposition: 'inline'
        }],
        html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:0;background:#080c20;color:#eef0fc;font-family:Arial,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#080c20"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;border:1px solid #253455;border-radius:20px;overflow:hidden;background:#151f3d;">
<tr><td bgcolor="#10162f" style="padding:30px 28px 8px;background:#10162f;"><div style="font:bold 40px Georgia,serif;color:#eef0fc;">livroz<span style="color:#caa9f3;">.</span></div><div style="font-size:13px;color:#eef0fc;margin-top:6px;">Sua biblioteca pessoal</div></td></tr>
<tr><td bgcolor="#10162f" style="padding:0;line-height:0;"><img src="cid:oceano-livroz@livroz" alt="Águas-vivas iluminadas em azul e lilás" width="558" style="display:block;width:100%;max-width:558px;height:auto;border:0;color:#eef0fc;font-size:14px;line-height:1.4;"></td></tr>
<tr><td bgcolor="#151f3d" style="padding:16px 28px 30px;color:#eef0fc;"><p style="font-size:11px;letter-spacing:2px;color:#caa9f3;margin:0 0 12px;">${recuperacao ? 'SEGURANÇA DA SUA CONTA' : 'SUA JORNADA COMEÇA AQUI'}</p><h1 style="font:normal 28px Georgia,serif;margin:0 0 16px;color:#eef0fc;">${recuperacao ? 'Recupere sua senha.' : 'Confirme seu cadastro.'}</h1><p style="font-size:15px;line-height:1.6;color:#a6b3d3;">${recuperacao ? 'Use o código abaixo na tela de recuperação de senha.' : 'Use o código abaixo na tela de cadastro para confirmar seu Gmail.'}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#253455" style="padding:24px 8px;border:1px solid #7997e6;border-radius:12px;"><div style="font-size:11px;letter-spacing:2px;color:#a6b3d3;">CÓDIGO DE VERIFICAÇÃO</div><div style="font:bold 34px Arial,sans-serif;letter-spacing:5px;color:#caa9f3;margin-top:12px;">${String(codigo).replace(/[^0-9]/g, '')}</div></td></tr></table>
<p style="font-size:14px;color:#eef0fc;line-height:1.6;">Válido por <strong>10 minutos</strong>. Não compartilhe este código.</p><p style="font-size:13px;line-height:1.6;color:#a6b3d3;">${recuperacao ? 'Se você não solicitou a recuperação de senha, ignore este e-mail.' : 'Se você não solicitou o cadastro, ignore este e-mail.'}</p></td></tr>
<tr><td align="center" bgcolor="#10162f" style="padding:20px;color:#a6b3d3;font-size:12px;border-top:1px solid #253455;">LIVROZ · Um oceano de histórias espera por você.</td></tr></table></td></tr></table></body></html>`,
        text: `Seu código de verificação é ${codigo}.\n\nEle é válido por 10 minutos. Não compartilhe este código. ${recuperacao ? "Se você não solicitou a recuperação de senha, ignore este e-mail." : "Se você não solicitou o cadastro, ignore este e-mail."}`
    });
}

function enviarCodigoCadastro(email, codigo) {
    return enviarCodigo(email, codigo);
}

function enviarCodigoRecuperacao(email, codigo) {
    return enviarCodigo(email, codigo, true);
}

module.exports = { enviarCodigoCadastro, enviarCodigoRecuperacao };
