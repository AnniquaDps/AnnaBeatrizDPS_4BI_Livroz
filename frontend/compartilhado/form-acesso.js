// ==================================================
// VISUALIZAÇÃO DA SENHA
// ==================================================

export function prepararSenha(formulario) {
    const botoes = formulario.querySelectorAll('.olho');
    for (const botao of botoes) {
        const idCampo = botao.getAttribute('aria-controls');
        const campo = document.getElementById(idCampo);
        botao.addEventListener('click', () => {
            const risco = botao.querySelector('.risco');
            if (campo.type === 'password') {

                // Exibe a senha

                campo.type = 'text';
                botao.setAttribute('aria-pressed', 'true');
                botao.setAttribute('aria-label', 'Ocultar senha');
                risco.hidden = false;
            } else {

                // Oculta a senha

                campo.type = 'password';
                botao.setAttribute('aria-pressed', 'false');
                botao.setAttribute('aria-label', 'Mostrar senha');
                risco.hidden = true;
            }
        });
    }

    // Remove a indicação de erro quando o usuário digita

    formulario.addEventListener('input', (evento) => {
        evento.target.removeAttribute('aria-invalid');
    });
}

// ==================================================
// VALIDAÇÃO DOS FORMULÁRIOS
// ==================================================

export function validarCampos(formulario, elementoErro) {
    const campos = formulario.querySelectorAll('input');
    const nomesCampos = {
        nome: 'seu nome',
        email: 'seu e-mail',
        senha: 'sua senha',
        confirmacao: 'a confirmação da senha'
    };

    for (const campo of campos) {
        campo.removeAttribute('aria-invalid');
        let mensagem = '';

        // Verifica se o campo está vazio

        if (campo.validity.valueMissing || !campo.value.trim()) {
            mensagem = 'Preencha ' + nomesCampos[campo.name] + '.';

        // Verifica se o e-mail é válido

        } else if (campo.validity.typeMismatch) {
            mensagem = 'Informe um e-mail válido.';

        // Verifica a quantidade mínima de caracteres

        } else if (
            campo.minLength > 0 &&
            campo.value.length < campo.minLength
        ) {
            mensagem = 'A senha precisa ter pelo menos ' +
                campo.minLength + ' caracteres.';

        // Verifica espaços nas extremidades da senha

        } else if (
            campo.name === 'senha' &&
            campo.minLength > 0 &&
            campo.value !== campo.value.trim()
        ) {

            mensagem = 'Retire os espaços do início ou do final da senha.';

        // Verifica se as senhas coincidem

        } else if (
            campo.name === 'confirmacao' &&
            campo.value !== formulario.elements.senha.value
        ) {
            mensagem = 'As senhas não coincidem.';
        }

        // Exibe a mensagem caso exista algum erro

        if (mensagem) {
            campo.setAttribute('aria-invalid', 'true');
            elementoErro.textContent = mensagem;
            campo.focus();
            return false;
        }
    }

    return true;
}