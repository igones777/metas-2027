# Minhas Metas 2027

**[Acessar Minhas Metas 2027](https://minhas-metas-2027-igones.s92581726.chatgpt.site)**

## Visão geral do projeto — Igones

Painel pessoal de planejamento anual: metas, hábitos, calendário, finanças, backups e acompanhamento de progresso.


Plataforma em português para planejar e acompanhar objetivos de 2027.

## Recursos

- Dashboard com indicadores reais, progresso e próximos compromissos.
- Metas por categoria, progresso, descrição e prazo.
- Hábitos diários com histórico, calendário de tarefas e prazos.
- Controle de receitas, despesas, saldo e gastos por categoria.
- Novas áreas: Sonhos, Cofrinho, Bens, Faculdade, Trabalho, Diário, Memórias, Carro, Estatísticas, Contagem regressiva, Cofre criptografado, Academia e Retrospectiva.
- Os dados dessas novas áreas e suas fotos são mantidos no navegador, separados do banco de contas. As áreas extras têm backup criptografado próprio; o cofre usa criptografia local e senha não recuperável.
- Conquistas desbloqueáveis, planejador automático por regras e tema claro/escuro.
- Backup e restauração em JSON.
- Diário íntimo separado: registra data, horário, link opcional e imagem local. Usa IndexedDB, não sincroniza com a conta; backup dedicado criptografado com senha.
- Modo local sem conta; cadastro, login e sincronização individual no servidor.

## Executar

Requer Node.js 22.13 ou mais recente (SQLite integrado, sem dependências externas).

```bash
npm start
```

Acesse http://localhost:3000. O arquivo de dados local fica em `data/metas.sqlite`. Defina `DATABASE_PATH` para outro caminho e `PORT` para outra porta.

Também é possível abrir `public/index.html` diretamente no navegador ou publicar somente a pasta `public` como site estático. Nesse modo, os dados ficam no navegador e não há login ou sincronização entre dispositivos. O arquivo index.html da raiz encaminha para public/ e é compatível com o workflow do GitHub Pages já existente no repositório.

## Publicar

Conecte o repositório ao Render como Web Service, usando `npm install` para build e `npm start` para executar (ou use o Blueprint `render.yaml`). O domínio personalizado precisa ser adquirido e configurado separadamente.

**Importante:** o serviço gratuito do Render não garante persistência do arquivo SQLite após reinícios/novos deploys. Para uso público real, configure um disco persistente em um plano compatível, defina `DATABASE_PATH` em seu caminho de montagem ou migre para um banco persistente. Sem isso, os dados de contas poderão ser perdidos. Exporte backups. Utilize HTTPS em produção.

O cadastro utiliza hash scrypt com salt individual e cookies de sessão HttpOnly, SameSite e Secure em produção. A conta não exige confirmação de e-mail nesta versão, não inclui recuperação de senha e a limitação de tentativas é básica. Antes de abrir para o público, implemente verificação de e-mail, recuperação de senha, monitoramento e políticas de privacidade adequadas.

O planejador trabalha com regras locais, sem uma integração paga de IA. Para usar uma IA generativa, uma integração autenticada de servidor deve ser configurada posteriormente. Nenhuma chave de API é incorporada ao projeto.

## Verificação rápida

```bash
npm run check
npm test
```

O projeto não inclui dados pessoais: o botão "Experimentar exemplo" cria registros fictícios editáveis.
