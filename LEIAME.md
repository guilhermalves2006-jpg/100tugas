# 100 Tugas — pôr o jogo online, de graça

Tudo o que está aqui é gratuito e não pede cartão de crédito:

- **Firebase (plano Spark)** guarda as salas, o leilão e o chat em tempo real.
- **GitHub Pages** aloja o site.

São uns 20 minutos, uma vez só.

## Ficheiros

| Ficheiro | Para que serve |
|---|---|
| `index.html` | A página do jogo |
| `jogo.js` | Salas, leilão ao vivo, bots, chat e jogos |
| `motor.js` | Táticas, força das equipas e simulação |
| `jogadores.js` | Os 885 jogadores (53 clubes), com os ratings |
| `config.js` | A ligação ao teu Firebase. **É o único ficheiro que tens de mudar** |
| `nota-100-tugas.svg` | O logótipo (a nota de 100 Tugas) |
| `regras-firebase.json` | As regras de segurança para colar no Firebase |

Antes de fazeres alguma coisa, abre o `index.html` no browser. Já dá para jogar contra bots. As salas com amigos só funcionam depois destes passos.

---

## Parte A — Base de dados (Firebase)

**1. Cria o projeto**
Vai a <https://console.firebase.google.com> e entra com uma conta Google. Carrega em *Criar um projeto* (ou *Adicionar projeto*), dá-lhe um nome, por exemplo `cem-tugas`, e desliga o Google Analytics (não é preciso). O projeto fica no plano **Spark**, que é o gratuito. Nunca carregues em *Upgrade* nem escolhas o plano *Blaze*.

**2. Cria a Realtime Database e cola as regras**
No menu da esquerda: *Criação* (*Build*) → **Realtime Database** → *Criar base de dados*.
- Localização: **Bélgica (europe-west1)**.
- Modo: *Começar no modo bloqueado* (*locked mode*).

Quando abrir, vai ao separador **Regras** (*Rules*), apaga o que lá está, cola o conteúdo do ficheiro `regras-firebase.json` e carrega em **Publicar**.
No separador *Dados* aparece o endereço da base de dados no topo (algo como `https://cem-tugas-default-rtdb.europe-west1.firebasedatabase.app`). Guarda-o, vais precisar dele no passo 4.

**3. Ativa o início de sessão anónimo**
*Criação* → **Authentication** → *Começar*. Depois, no separador **Método de início de sessão** (*Sign-in method*), escolhe **Anónimo**, ativa e guarda.
(Os jogadores não criam conta. Isto só serve para cada pessoa ter uma identidade dentro da sala.)

**4. Liga o jogo ao Firebase (config.js)**
Carrega na roda dentada → **Definições do projeto** → separador *Geral* → em *As tuas apps* carrega no ícone **`</>`** (Web). Dá-lhe um nome, por exemplo `100 Tugas`, **não** marques o Firebase Hosting e carrega em *Registar app*.
Aparece um bloco `const firebaseConfig = { ... }`. Abre o `config.js` com o Bloco de Notas e copia cada valor para o sítio certo, entre as aspas:

```js
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "cem-tugas.firebaseapp.com",
  databaseURL: "https://cem-tugas-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "cem-tugas",
  storageBucket: "cem-tugas.firebasestorage.app",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abc123"
};
```

Se o `databaseURL` não vier no bloco, usa o endereço que guardaste no passo 2.
A `apiKey` não é secreta. No Firebase ela vai mesmo no site, e quem protege os dados são as regras do passo 2.

---

## Parte B — O site (GitHub Pages)

**5. Cria uma conta no GitHub**
<https://github.com> → *Sign up*. É grátis.

**6. Cria o repositório e carrega os ficheiros**
Carrega no **+** (canto superior direito) → *New repository*.
- Nome: `100tugas`
- Visibilidade: **Public** (o GitHub Pages é grátis para repositórios públicos)
- Carrega em *Create repository*.

Na página que aparece, carrega em **uploading an existing file**, arrasta **todos** os ficheiros desta pasta (com o `config.js` já preenchido) e carrega em *Commit changes*.

**7. Liga o GitHub Pages**
No repositório: *Settings* → **Pages** → em *Source* escolhe *Deploy from a branch* → *Branch*: `main` e `/ (root)` → *Save*.
Espera 1 a 2 minutos. O jogo fica em:
`https://O-TEU-UTILIZADOR.github.io/100tugas/`

**8. Autoriza o teu endereço no Firebase**
Firebase → *Authentication* → separador **Definições** (*Settings*) → *Domínios autorizados* (*Authorized domains*) → *Adicionar domínio* → escreve `O-TEU-UTILIZADOR.github.io` → *Adicionar*.

Para testar, abre o endereço no computador e cria uma sala. Depois abre o link no telemóvel (ou manda-o a um amigo). A sala também aparece na lista de **Salas abertas** de quem abrir o site.

---

## Limites do plano grátis

- **Firebase Spark:** 100 pessoas ligadas ao mesmo tempo, 1 GB guardado e 10 GB por mês de transferência. Um jogo de 4 pessoas gasta poucos MB, por isso dá para centenas de jogos por mês. Se algum dia chegares ao limite, o Firebase deixa simplesmente de aceitar ligações até ao mês seguinte. Não cobra nada, porque não há cartão associado.
- **GitHub Pages:** grátis para repositórios públicos.
- As salas com mais de 6 horas são apagadas automaticamente quando alguém cria uma sala nova, por isso a base de dados não enche.

## Atualizar o jogo

No GitHub, abre o repositório → *Add file* → *Upload files* → arrasta o ficheiro novo, com o mesmo nome → *Commit changes*. Passado um minuto o site está atualizado.

## Mudar coisas

- **Jogadores e ratings:** `jogadores.js`. Cada jogador é `Nome POSIÇÃO GERAL`, por exemplo `Trincão ED 81`. Também podes pôr os 6 atributos (RIT/REM/PAS/DRI/DEF/FÍS), por exemplo `Mbappé PL 91 97/90/81/92/37/78`. Se não os puseres, o jogo calcula-os a partir da posição e do geral. Os ratings são aproximados aos do FC 27, não são os oficiais.
- **Fotos:** o jogo aceita um ficheiro opcional `fotos.js` com `window.FOTOS = { "Nome do jogador": "https://endereço-da-imagem" };`. Usa só imagens que tenhas direito a usar. Sem esse ficheiro, as cartas mostram o avatar com as cores do clube.
- **Tempos do leilão:** no início do `jogo.js` (`T_INICIAL = 10000` são os 10 s, `T_LANCE = 3000` os 3 s depois de cada lance, `T_COLOCAR = 5000` os 5 s para pôr no onze, `T_AJUSTES = 30000` os 30 s antes dos jogos).

## Se aparecer um erro

- *"Falta ativar o início de sessão Anónimo"*: falta o passo 3.
- *"A base de dados recusou o acesso"*: as regras do passo 2 não foram publicadas.
- *"Este endereço não está autorizado"*: falta o passo 8.
- *"O modo online ainda não está ligado"*: o `config.js` está vazio ou falta o `databaseURL`.
