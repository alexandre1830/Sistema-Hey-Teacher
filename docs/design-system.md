# Design e identidade visual Hey, Teacher!

Regras copiadas do portal do aluno (`alexandre1830/portal-hey-teacher`, commit `4dbfb33`, 2026-12-14): `docs/design-system.md`, `site/css/tokens.css`, `site/css/base.css` e `site/css/components.css`. O portal é a fonte; se ele mudar, atualize esta cópia.

**Estado:** referência. As telas deste sistema ainda usam o visual anterior (ver "Diferenças neste sistema").

Arquivos em `docs/design-system/`: `tokens.css` (cópia exata, com todos os valores do tema claro e do escuro) e os dois logos sem fundo.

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

## Diferenças neste sistema

O navy e o vermelho da marca já são os mesmos. O que ainda difere:

| Item | Hoje | Regra |
| --- | --- | --- |
| Fonte | Inter em tudo | Bricolage, Jakarta e JetBrains Mono |
| Neutros | Cinzas `--gray-*` | Tons azulados `--ink`, `--mute-ink`, `--line` |
| Texto apagado | `#9ca3af` (contraste baixo sobre branco) | `#575E7C` |
| Sucesso e alerta | `#15803d`, `#b45309` | `#1E7A4C`, `#805500` |
| Botão primário | Navy, cantos de 8 px | Vermelho em gradiente, pílula |
| Altura de controles | 40 px | 44 a 46 px |
| Raios | 8, 12, 16 px | 12, 18, 28 px e pílula |
| Logo | PNG com fundo sólido | PNG sem fundo |
| Ícones | Font Awesome | Lucide |
| Menu no celular | Gaveta lateral | Barra de abas no rodapé |

Ao aplicar:

- `tokens.css` não pode ser só ligado às páginas: `--radius-xl` existe nos dois sistemas com valores diferentes (16 e 28 px). O caminho é levar os valores para `css/base.css` e `css/dark.css`.
- A chave do tema é outra: `ht_theme` aqui, `ht-theme` no portal.
- O administrador tem 7 páginas, e a barra de abas do portal foi pensada para 5 itens: é preciso decidir o que fica nela.
