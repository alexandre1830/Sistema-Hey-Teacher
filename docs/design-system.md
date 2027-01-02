# Design e identidade visual Hey, Teacher!

Regras copiadas do portal do aluno (`alexandre1830/portal-hey-teacher`, commit `4dbfb33`, 2026-12-14): `docs/design-system.md`, `site/css/tokens.css`, `site/css/base.css` e `site/css/components.css`. O portal é a fonte; se ele mudar, atualize esta cópia.

**Estado:** aplicado em 2026-12-15 em todas as telas. Este arquivo descreve o portal; o que aqui é diferente está em "Neste sistema".

Arquivos em `docs/design-system/`: `tokens.css` (cópia exata, com todos os valores do tema claro e do escuro; serve de consulta, as páginas não a carregam). Os dois logos sem fundo ficam em `images/`.

## Direção

Um ambiente acolhedor com a cara do site institucional: navy profundo como base, vermelho da marca só para ação e destaque, títulos em Bricolage Grotesque, rótulos em mono, botões em pílula. Elementos de assinatura: a faixa fina em gradiente vermelho → vermelho claro → azul claro, os brilhos radiais suaves e os cartões navy.

## Cores

| Papel | Claro | Escuro | Token |
| --- | --- | --- | --- |
| Navy da marca | `#032d6f` | igual | `--navy` (`--navy-dark` `#021f4d`, `--navy-deep` `#011638`, `--navy-light` `#8095b6`) |
| Vermelho da marca | `#a60404` | igual | `--red` (`--red-dark` `#7a0303`, `--red-light` `#d18180`) |
| Fundo da página | `#F5F7FB` | `#0B1322` | `--page-bg` |
| Cartão | `#FFFFFF` | `#131D31` | `--surface` |
| Cabeçalho de tabela, rodapé de diálogo | `#FAFBFE` | `#18243C` | `--surface-2` |
| Texto | `#0B1020` | `#E8EDF7` | `--ink` |
| Texto secundário | `#2B3154` | `#C3CCDD` | `--ink-soft` |
| Texto apagado | `#575E7C` | `#A9B4CA` | `--mute-ink` |
| Títulos e links | navy | `#B6CAF6` | `--fg-brand` |
| Texto em vermelho, item ativo, erro | vermelho | `#FF9C99` | `--fg-accent` |
| Preenchimento com texto branco | navy | `#3D63B5` | `--fill-brand` |
| Sucesso | `#1E7A4C` | `#5BD39B` | `--success` |
| Alerta (texto) | `#805500` | `#F2C97A` | `--warning-ink` |
| Vermelho claro sobre navy | `#F2BDBC` | igual | `--red-tint` |

Gradientes: `--grad-brand` (fundos navy), `--grad-accent` (faixas de 3 a 5 px), `--grad-cta` (botão primário).

Cores por habilidade (`--skill-*`: reading, listening, writing, speaking, grammar, vocabulary): só em ícone, faixa e fundo tingido. O texto fica em `--ink` ou `--fg-brand`.

Regras:

- Nada de hex solto nos componentes: use o token.
- Componentes usam os tokens semânticos (`--fg-brand`, `--surface`, `--line`), não `--navy` e `--white`, para o tema escuro funcionar. Exceção: o que fica sobre fundo navy, igual nos dois temas.
- Texto apagado é `--mute-ink`; `--mute` só tem contraste suficiente sobre branco puro.
- Cor nunca é o único sinal: todo selo de situação tem texto.

## Tipografia

| Papel | Fonte | Token |
| --- | --- | --- |
| Títulos, números de destaque, iniciais | Bricolage Grotesque 500–800 | `--font-display` |
| Texto, botões, formulários, `h3` | Plus Jakarta Sans 400–700 | `--font-sans` |
| Rótulos, datas, cronômetros | JetBrains Mono 500 | `--font-mono` |

- `h1`: peso 700, `clamp(1.85rem, 3.2vw, 2.5rem)`, espaçamento `-0.025em` (destaque `-0.035em`).
- `h2`: peso 650, `clamp(1.25rem, 2vw, 1.45rem)`, espaçamento `-0.015em`. `h3`: Jakarta 700, `1.1rem`.
- Corpo: 16 px, entrelinha 1,55.
- Rótulo mono: maiúsculas, cerca de `.7rem`, espaçamento de `.12em` a `.14em`.
- Nunca usar `--font-display` em parágrafo.
- A Fraunces (`--font-serif`) é do site institucional; não usar aqui.

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500&display=swap">
```

## Espaço, raio, sombra e movimento

- Espaços: 4, 8, 12, 16, 24, 32, 48, 64 px (`--space-1` a `--space-8`). Conteúdo até 1120 px; formulário até 560 px.
- Raios: campos e avisos 12 px; cartões e tabelas 18 px (`--radius-card`); destaque, diálogo e login 28 px (`--radius-xl`); botões e selos em pílula.
- Sombras tingidas de navy: `--shadow-1` em repouso, `--shadow-2` em hover e destaque, `--shadow-3` em camadas.
- Tempos: 150 ms (microinteração), 250 ms (troca de estado), 450 ms (entrada de bloco).
- Blocos da página entram subindo 12 px, com atraso escalonado de 50 ms. Cartão sobe 3 px no hover; botão sobe 1–2 px e encolhe a 98 % no clique.
- Tudo some com `prefers-reduced-motion`.

## Logos

- `logo-hey-teacher.png` (balão navy): fundos claros.
- `logo-hey-teacher-negativo.png` (balão branco): fundos navy e topo do tema escuro.
- PNG sem fundo, sem margem, 560 px de largura. Ao trocar, mantenha fundo transparente e sem margem.

## Moldura

- A partir de 1024 px: barra lateral fixa de 264 px em `--grad-brand`, com brilho vermelho embaixo, faixa `--grad-accent` de 4 px no topo, logo negativo (150 px), menu com ícones e cartão do usuário no rodapé. Item ativo: fundo branco a 13 % e marcador `--red-tint` à esquerda.
- Abaixo de 1024 px: barra de topo clara de 64 px, com efeito de vidro, e barra de abas fixa no rodapé, com 5 itens no portal. Sem menu escondido.
- Fundo da página: `--page-bg` com dois brilhos radiais suaves, vermelho claro à direita e azul claro à esquerda.
- Ícones de traço do Lucide, sempre decorativos (`aria-hidden`); o nome vem do texto ao lado.
- Pontos de quebra: 640, 900 e 1024 px.

## Componentes

| Componente | Regra |
| --- | --- |
| Botão | Pílula, peso 700, altura mínima 44 px. Primário: `--grad-cta` com texto branco. Secundário: contorno que preenche com `--fill-brand` no hover. Perigo: contorno vermelho que preenche no hover. Sobre navy: branco com texto navy |
| Campo | Altura 46 px, borda 1,5 px, raio 12 px, rótulo em peso 700 acima; foco com borda vermelha e anel `--focus-ring` |
| Cartão | `--surface`, borda `--line`, raio 18 px, `--shadow-1` |
| Tabela | Dentro de moldura de cartão; cabeçalho em `--surface-2`, maiúsculas de `.74rem`; linha realça no hover; rola dentro da moldura |
| Selo | Pílula de `.75rem`, peso 700, fundo tingido da própria cor; bolinha como reforço |
| Aviso | Fundo tingido, raio 12 px, barra de 4 px à esquerda na cor do tipo |
| Aviso flutuante | Fundo `--navy-deep`, texto branco, barra de 4 px à esquerda; no celular fica acima da barra de abas |
| Diálogo | Até 560 px, raio 28 px, fundo da tela navy a 50 % com desfoque, rodapé em `--surface-2` |
| Título de seção | `h2` com marcador vertical vermelho de 5 px antes |
| Destaque | Cartão `--grad-brand`, raio 28 px, brilhos, faixa de 4 px, rótulo mono em `--red-tint` e números em `--font-display` |
| Login | A partir de 900 px: painel navy com logo negativo e frase grande à esquerda, cartão à direita; abaixo, só o cartão |
| Estados | Carregando: esqueleto. Vazio: borda tracejada com selo do balão de conversa. Erro: aviso com "Tentar de novo" |

## Tema claro e escuro

Três opções: claro, escuro e automático (segue o aparelho). As cores da marca, os gradientes, o destaque e a barra lateral não mudam entre os temas. Em `tokens.css` os valores do escuro aparecem em dois blocos iguais: ao mudar um, mude o outro.

## Acessibilidade (não negociável)

Contraste de texto ≥ 4,5:1 e de ícones ≥ 3:1; foco visível (vermelho no claro, branco sobre navy); alvos de toque ≥ 44 px (abas com 56 px); nada rola na horizontal em 360 px; o foco não fica atrás das barras fixas.

## Neste sistema

Os tokens ficam no `:root` de `css/base.css`; `css/dark.css` só troca valores deles (e guarda os componentes da página Progresso). Para mudar uma cor, mude o token, não o componente.

Nomes que são outros aqui:

| Portal | Aqui |
| --- | --- |
| `--fg-brand` | `--color-primary` (texto, ícone e borda; clareia no escuro) |
| `--fg-accent` | `--color-secondary` |
| `--fill-brand` | `--fill-brand` (fundo com texto branco por cima) |
| `--ink`, `--ink-soft`, `--mute-ink` | `--text-primary`, `--text-secondary`, `--text-muted` |
| `--line`, `--line-strong` | `--gray-200`, `--gray-300` |
| `--radius-card` | `--radius-lg` |

Cuidado: `--color-primary` nunca vai em `background` com texto branco, porque no escuro ele é azul-claro. Use `--fill-brand`. Fundo de cartão é `--surface`; `--color-white` é sempre branco.

Diferenças mantidas de propósito:

| Item | Aqui | Portal |
| --- | --- | --- |
| Menu no celular | Gaveta lateral (são 10 páginas) | Barra de abas com 5 itens |
| Barra lateral fixa | A partir de 768 px; recolhida por padrão (76 px, só ícones e capelo), aberta com 244 px até 1199 px e 264 px depois (`ht_menu`) | A partir de 1024 px |
| Ícones | Font Awesome | Lucide |
| Tema | Claro ou escuro, na página de perfil (`perfil/`), chave `ht_theme` | Também automático, chave `ht-theme` |
| Verde de sucesso no claro | `#1B7046` (4,5:1 dentro dos registros de pagamento) | `#1E7A4C` |
| Altura de controles | 44 px (38 px nos pequenos) | 44 a 46 px |
| Largura do conteúdo | Até 1440 px (tabelas e calendário) | Até 1120 px |

Os gráficos de Finanças leem as cores dos tokens em `js/financas.js` e se redesenham ao trocar o tema.

E-mails (`supabase/templates/`): mesmo visual, com as cores escritas direto no HTML, porque leitores de e-mail não aceitam variáveis CSS. Todo gradiente tem uma cor sólida de reserva e as fontes caem para Arial. O Supabase não lê estes arquivos: depois de mudar um, cole o conteúdo em Authentication › Emails › Templates. O logo vem de `images/logo-hey-teacher-negativo.png` no site publicado; não renomeie nem apague esse arquivo (nem `logo-branco.png`, enquanto o modelo antigo estiver no painel).
