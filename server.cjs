const http=require('node:http'), fs=require('node:fs'),path=require('node:path')
const {randomInt,randomUUID}=require('node:crypto')
const {WebSocketServer}=require('./lan/ws')
const html=fs.readFileSync(path.join(__dirname,'index.html'))
const port=Number(process.env.PORT||8080)
const server=http.createServer((req,res)=>{
 const route=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 if(route==='/pages'){
 const address=process.env.RENDER_EXTERNAL_URL||process.env.PUBLIC_URL||''
 if(!/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]+)?\/?$/.test(address)){res.writeHead(400);return res.end('Set PUBLIC_URL to your HTTPS server origin')}
 res.setHeader('Content-Type','text/html; charset=utf-8')
 res.setHeader('Content-Disposition','attachment; filename="index.html"')
 return res.end(html.toString().replace('const defaultServer = "";','const defaultServer = '+JSON.stringify(new URL(address).origin)+';'))
 }
 if(route==='/health')return res.end('dich-8')
 if(!['/','/index.html'].includes(route)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)
})
const rooms=new Map()
function send(c,data){if(c?.readyState===1){if(c.bufferedAmount>524288)return c.terminate();c.send(JSON.stringify(data))}}
function reject(c,error){send(c,{error});c.close(4000)}
function roomFactory(code,g){
 const demo=true,shared=false
 const games = [
  [
    "Бункер",
    4,
    "Убеди остальных, что без тебя им конец.",
    "#ffcd51",
    1,
    "Раскрывайте по одной черте за раунд. Обсудите, кто нужен убежищу, и голосуйте за выселение. Мест хватит половине. При повторной ничьей решает жребий.",
  ],
  [
    "Квиз на скорость",
    2,
    "Думай быстро. Или хотя бы угадывай.",
    "#bca4fa",
    2,
    "Пять вопросов по 20 секунд. Верный ответ даёт 500 очков и до 500 сверху за скорость.",
  ],
  [
    "Суд над другом",
    4,
    "Адвокат, ваш клиент опять влип.",
    "#ffa8bc",
    1,
    "Подсудимый оправдывается, прокурор обвиняет, адвокат защищает. Только присяжные голосуют. При равенстве голосов суд оправдывает.",
  ],
  [
    "Шпион",
    3,
    "Вычисли, кто здесь не в теме.",
    "#98dcca",
    1,
    "По очереди задавайте вопросы о месте, не называя его. После голосования пойманный шпион может спастись, угадав локацию.",
  ],
  [
    "Пьяный гений",
    3,
    "Придумай ложь, в которую поверят.",
    "#ffb254",
    2,
    "Введите ложный ответ, затем найдите верный среди чужих. За правду +2, за каждого обманутого +1. Три раунда.",
  ],
  [
    "Кто из нас?",
    3,
    "Выбери главного подозреваемого.",
    "#ff806c",
    3,
    "Пять анонимных голосований. Побеждает тот, кого чаще выбирали. Можно пропустить любой вопрос.",
  ],
  [
    "Счёт пошёл",
    2,
    "Устный счёт под давлением.",
    "#9ed2ff",
    2,
    "Семь примеров по 15 секунд. За верный ответ от 500 до 1000 очков в зависимости от скорости.",
  ],
  [
    "Мафия",
    5,
    "Город засыпает. Дружба тоже.",
    "#cbacf6",
    1,
    "Ночью мафия выбирает жертву, доктор лечит, комиссар проверяет одного игрока. Днём город голосует за изгнание. При равенстве голосов никто не выбывает.",
  ],
  [
    "Ближе всех",
    2,
    "Назови число. Попади в цель.",
    "#c2e978",
    2,
    "Пять раундов по 30 секунд. Кто ближе к правильному числу, получает 2 очка. За точное попадание ещё 1.",
  ],
];
const split = (s) => s.split("|"),
  pick = (a) => a[Math.floor(Math.random() * a.length)];
function mix(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const quiz = split(
  "Что из этого ягода с точки зрения ботаники?/Банан/Малина/Клубника/Вишня|Какая планета вращается вокруг оси дольше, чем вокруг Солнца?/Венера/Марс/Меркурий/Сатурн|Что измеряют в омах?/Сопротивление/Мощность/Заряд/Силу тока|Кто написал «Нос»?/Гоголь/Чехов/Пушкин/Булгаков|В каком городе стоит Колизей?/Рим/Милан/Неаполь/Афины|Сколько бит в октете?/8/16/4/32|Какой химический символ у серебра?/Ag/Au/Al/Si|Где находится море Спокойствия?/На Луне/На Земле/На Марсе/На Венере|Какое число в двоичной системе записывается как 1010?/10/12/8/5|Чего боится арахнофоб?/Пауков/Арахиса/Высоты/Толпы|Столица Австралии?/Канберра/Сидней/Мельбурн/Окленд|Сколько сердец у осьминога?/3/2/1/8|Какой протокол обычно использует порт 443?/HTTPS/SSH/FTP/SMTP|Кто нарисовал «Крик»?/Мунк/Моне/Ван Гог/Дали|Чему равно 0! в математике?/1/0/−1/10|Самая большая пустыня Земли?/Антарктическая/Сахара/Гоби/Аравийская|Сколько фигур на доске в начале шахматной партии?/32/64/16/24|Какой газ преобладает в атмосфере Земли?/Азот/Кислород/Водород/Аргон|Что означает HTML-тег br?/Перенос строки/Жирный шрифт/Ссылка/Цитата|Какой инструмент имеет 88 клавиш в стандартном современном варианте?/Рояль/Скрипка/Гобой/Труба",
);
const nums = split(
  "Сколько минут в неделе?/10080|Сколько костей обычно насчитывают у взрослого человека?/206|Высота Эйфелевой башни с антенной в метрах?/330|В каком году вышел первый iPhone?/2007|Сколько секунд в сутках?/86400|Сколько точек пересечения на доске для го размером 19 × 19?/361|Среднее расстояние от Земли до Луны в км?/384400|Сколько метров в марафоне?/42195|Сколько граней у икосаэдра?/20|Сколько эпизодов в сериале «Во все тяжкие»?/62|Сколько клавиш у стандартного рояля?/88|Сколько спутников у Марса?/2|Сколько секунд в трёх часах?/10800|В каком году открыли московское метро?/1935|Сколько пикселей в кадре Full HD?/2073600",
);
const lies = split(
  "Как называется боязнь длинных слов (короткий вариант термина)?/Сескипедалофобия|Какое животное оставляет кубические экскременты?/Вомбат|Как называется пластиковый наконечник шнурка?/Эглет|Как называется запах после дождя?/Петрикор|Как называется точка над строчной латинской i по-английски?/Tittle|Что изучает оология?/Яйца птиц|Как называется детёныш тюленя с белым мехом?/Белёк|Как называется проволочная уздечка на пробке шампанского?/Мюзле|Как называется знак в виде переплетённых букв на гербе?/Вензель",
);
const locations = split(
  "Баня|Морг|Свадьба|Ночной клуб|Аэропорт|Тюрьма|Стоматология|Казино|Подлодка|Автосервис|Роддом|Суд|Музей|Цирк|Супермаркет|Общага",
);
const polls = split(
  "первым продаст нас за шаурму|уснёт на собственной свадьбе|выиграет спор, даже не поняв тему|заведёт канал про успех после одного удачного дня|придёт на работу в воскресенье|потеряется в однокомнатной квартире|станет мэром по приколу|начнёт спорить с навигатором|пойдёт за хлебом и вернётся с котом|случайно запустит культ|протрындит весь отпуск с барменом",
);
const adult = split(
  "напишет бывшим «ты спишь?» прямо со свадьбы|перепутает чат для флирта с рабочим|проснётся после тусовки в другом городе|забудет имя человека прямо на свидании|будет флиртовать с голосом банкомата|попытается соблазнить курьера ради скидки|отправит голосовое на семь минут после секса",
);
const crimes = split(
  "Продал друзьям подписку на собственный Wi-Fi|Подменил все песни в караоке гимном школы|Заказал 40 кг майонеза за счёт компании|Украл у соседей пятницу|Сдал чужую ванну в аренду как бассейн|Вызвал такси, чтобы перевезти один пельмень|Подделал результаты голосования за пиццу",
);
const traits = ["Профессия", "Багаж", "Фобия", "Талант", "Секрет"].map(
  (t, i) => [
    t,
    split(
      [
        "Сантехник|Хирург|Сварщик|Пчеловод|Диджей|Агроном|Клоун|Программист|Бариста|Повар|Ветеринар|Электрик",
        "Ящик тушёнки|Гитара|Семена|Палатка|Радиостанция|Самогонный аппарат|Килограмм блёсток|Аптечка|Генератор|Надувная акула",
        "Темнота|Люди|Тишина|Вода|Клоуны|Замкнутые пространства|Насекомые|Собственный голос",
        "Чиню всё скотчем|Помню все анекдоты|Развожу огонь|Сплю стоя|Фильтрую воду|Готовлю из коры|Читаю по губам",
        "Знаю код склада|Храплю как трактор|Прятал еду|Несу запасную карту|Умею водить танк|Съел инструкцию к бункеру",
      ][i],
    ),
  ],
);
traits.push([
  "Связи",
  split(
    "Брат строил убежище|Сестра на радиовышке|Должен денег коменданту|Знаком с контрабандистом|Отец картограф|Бывшая командует спасателями|Друг на складе топлива",
  ),
]);
const incidents = [
  ["Авария шлюза", "Назовите свою профессию. Кто из вас возьмётся за ремонт?"],
  ["Склад затоплен", "Раскройте багаж. Что вы успели спасти?"],
  [
    "Паника в тоннеле",
    "Признайтесь в своей фобии, пока вас не отправили на разведку.",
  ],
  ["Смена без инженера", "Покажите талант, который поможет пережить ночь."],
  ["Утечка данных", "На сервере нашли ваше дело. Раскройте секрет первыми."],
  ["Сигнал извне", "Расскажите о своих связях. Кто ответит по рации?"],
];
let s,
  secret,
  deck,
  answers,
  correct,
  owners,
  limit,
  started,
  timeout,
  spy,
  locationName,
  defendant,
  roles,
  disaster;
const alive = () => s.players.filter((x) => !x.out),
  ids = () => alive().map((x) => x.id),
  player = (i) => s.players.find((x) => x.id === i),
  nameOf = (i) => player(i)?.name || "—";
function start() {
  if(s.g===9)return pkStart()
  if (alive().length < games[s.g][1]) return;
  secret = {};
  roles = {};
  s.players.forEach((x) => {
    secret[x.id] = {};
    x.score = 0;x.streak=0;x.ms=null;x.ready=false;
    x.cards = [];
  });
  s.r = 0;
  s.max = { 1: 5, 4: 3, 5: 5, 6: 7, 8: 5 }[s.g] || 0;
  deck = mix(
    { 1: quiz, 4: lies, 5: s.hot ? adult : polls, 8: nums }[s.g] || [],
  );
  let a = mix(ids());
  s.shield = 0;
  s.crisis = null;
  s.world = "";
  s.cast = "";
  if (s.g === 0) {
    deck = mix([0, 1, 2, 3, 4, 5]);
    disaster = pick(
      split(
        "Ядерная зима на два года|Грибы захватили планету|Потоп уничтожил города|Нашествие гигантских ос|Роботы объявили людей вредителями",
      ),
    );
    s.world = disaster;
    const packs = traits.map(([, v]) => mix(v));
    a.forEach(
      (i, n) =>
        (secret[i].cards = traits.map(
          ([t], j) => t + " · " + packs[j][n % packs[j].length],
        )),
    );
  }
  if (s.g === 2) {
    defendant = a[0];
    s.castIds = a.slice(0, 3);
    s.cast = a
      .slice(0, 3)
      .map(
        (i, n) => ["Подсудимый", "Адвокат", "Прокурор"][n] + " — " + nameOf(i),
      )
      .join(" • ");
  }
  if (s.g === 3) {
    spy = a[0];
    locationName = pick(locations);
    a.forEach(
      (i) =>
        (secret[i].role =
          i === spy
            ? "Ты шпион. Выясни локацию."
            : "Локация — " + locationName),
    );
  }
  if (s.g === 7) {
    a.forEach((i, n) => {
      roles[i] =
        n < Math.floor(a.length / 4)
          ? "Мафия"
          : n === Math.floor(a.length / 4)
            ? "Доктор"
            : n === Math.floor(a.length / 4) + 1
              ? "Комиссар"
              : "Мирный житель";
    });
    a.forEach(
      (i) =>
        (secret[i].role =
          roles[i] +
          (roles[i] === "Мафия"
            ? " · команда — " +
              a
                .filter((j) => roles[j] === "Мафия")
                .map(nameOf)
                .join(", ")
            : "")),
    );
  }
  round();
}
function round() {
  if(s.g===9)return pkRound()
  s.r++;s.revotes=0;
  s.detail = "";
  let g = s.g;
  if (g === 0) {
    s.shield = 0;
    const ix = deck.pop();
    s.crisis = [...incidents[ix], traits[ix][0]];
    return phase("reveal", "Какую карту раскрыть?", [], 0, "start");
  }
  if (g === 2)
    return phase("jury", pick(crimes), ["Виновен", "Оправдать"], 0, "vote");
  if (g === 3) return phase("vote", "Кто шпион?", [], 0, "vote");
  if (g === 7) return phase("night", "Ночь " + s.r, [], 0, "night");
  if (g === 5)
    return phase("vote", "Кто из нас " + deck.pop() + "?", [], 0, "vote");
  let [q, a, ...choices] = (deck.pop() || "").split("/");
  if (g === 6) {
    let x = 2 + Math.floor(Math.random() * 18),
      y = 2 + Math.floor(Math.random() * 16),
      z = Math.floor(Math.random() * 41);
    q = x + " × " + y + " + " + z + " = ?";
    a = String(x * y + z);
    choices = mix([-10, -2, 1, 3, 7, 10])
      .slice(0, 3)
      .map((d) => String(+a + d));
  }
  correct = a;
  phase(
    g === 4 ? "lie" : g === 8 ? "number" : "quiz",
    q,
    g === 1 || g === 6 ? mix([a, ...choices]) : [],
    g === 4 ? 60 : g === 8 ? 30 : g === 6 ? 15 : 20,
    s.r === 1 ? "start" : "ask",
  );
}
function action(i) {
  if(s.g===9)return pkChoices(i)
  if (!ids().includes(i)) return null;
  const mode = s.mode;
  if (mode === "lie" || mode === "number") return mode;
  if (mode === "reveal")
    return secret[i].cards.length ? secret[i].cards : ["Нет карт"];
  if (mode === "vote")
    return [
      ...alive()
        .filter((x) => s.g === 5 || (x.id !== i && x.id !== s.shield))
        .map((x) => x.name),
      "Пропустить",
    ];
  if (mode === "jury" && s.castIds.includes(i)) return null;
  if (mode === "guess" && i !== spy) return null;
  if (mode === "find") return s.options.filter((a) => !owners[a]?.includes(i));
  if (mode === "night") {
    if (roles[i] === "Мирный житель") return null;
    return alive()
      .filter(
        (x) =>
          roles[i] === "Доктор" ||
          (x.id !== i && (roles[i] !== "Мафия" || roles[x.id] !== "Мафия")),
      )
      .map((x) => x.name);
  }
  return s.options?.length ? s.options : null;
}
const fastGame=()=>[1,6,8].includes(s.g)&&!shared
function pauseShow(){
 if(!fastGame()||s.mode!=='result')return
 clearTimeout(timeout)
 if(s.until){s.rest=Math.max(1000,s.until-Date.now());s.until=0}
 else{s.until=Date.now()+s.rest;timeout=setTimeout(round,s.rest)}
 broadcast()
}
function phase(mode, q, options = [], seconds = 0, cue = "result") {
  clearTimeout(timeout);
  answers = new Map();
  started = Date.now();
  limit = shared ? 0 : seconds * 1000;
  Object.assign(s, {
    mode,
    q,
    options,
    until: limit ? started + limit : 0,
    turn: s.turn + 1,
    count: 0,
    cue,
  });
  if(fastGame()&&mode==='result'){
   s.rest=6000;s.until=started+s.rest
   timeout=setTimeout(round,s.rest)
  }
  if(fastGame()&&(mode==='quiz'||mode==='number')){
   s.review=null
   for(const p of s.players){p.delta=0;p.ready=false;secret[p.id]={}}
  }
  s.total = ids().filter((i) => action(i)).length;
  if (limit) timeout = setTimeout(resolve, limit);
  broadcast();
  if (demo) {
    let session = s,
      turn = s.turn;
    alive()
      .filter((x) => x.bot)
      .forEach((x) =>
        setTimeout(
          () => {
            if (s !== session || s?.turn !== turn || !demo) return;
            let a = action(x.id);
            if (a)
              submit(
                x.id,
                a === "lie"
                  ? pick(["Фуфломицин", "Лемур", "Бряк", "Хрум", "Карась"]) +
                      x.id
                  : s.g === 0 && mode === "vote"
                    ? pick(a.slice(0, -1))
                    : s.g === 0 && mode === "reveal" && Math.random() < 0.14
                      ? a.find((v) => v.startsWith(s.crisis[2])) || pick(a)
                      : a === "number"
                        ? String(Math.round(+correct * Math.random() * 2))
                        : pick(a),
              );
          },
          (mode === "night" ? 4900 : 600) + Math.random() * 1800,
        ),
      );
  }
}
function submit(i, v) {
  if(s.g===9)return pkSubmit(i,v)
  let a = action(i);
  if (
    !a ||
    answers.has(i) ||
    typeof v !== "string" ||
    !v.trim() ||
    v.length > 100 ||
    (limit && Date.now() > s.until)
  )
    return;
  v = v.trim();
  if (
    (Array.isArray(a) && !a.includes(v)) ||
    (a === "number" && !/^-?\d{1,12}$/.test(v))
  )
    return;
  if (a === "lie" && v.toLowerCase() === correct.toLowerCase()) v = "Пропуск";
  if(fastGame()){secret[i]={choice:v};player(i).ready=true}
  answers.set(i, { v, t: Date.now() - started });
  s.count++;
  if (shared) {
    queue.shift();
    broadcast();
    return;
  }
  if (s.count === s.total) resolve();
  else broadcast();
}
function leaders(list) {
  let tally = new Map();
  for (let v of list)
    if (v !== "Пропустить") tally.set(v, (tally.get(v) || 0) + 1);
  return [...tally.keys()].filter(
    (k) => tally.get(k) === Math.max(...tally.values()),
  );
}
function finish(q, detail = "") {
  s.detail = detail;
  phase("end", q, [], 0, "end");
}
function score(q, detail) {
  s.detail = detail;
  if (s.r === s.max) {
    let top = Math.max(...alive().map((x) => x.score));
    return finish(
      "Победа — " +
        alive()
          .filter((x) => x.score === top)
          .map((x) => x.name)
          .join(", "),
      q + " · " + detail,
    );
  }
  phase("result", q);
}
function mafiaCheck(msg) {
  let n = ids().filter((i) => roles[i] === "Мафия").length;
  if (!n || n * 2 >= ids().length) {
    finish(
      n ? "Мафия победила" : "Город победил",
      msg +
        " · " +
        Object.keys(roles)
          .map((i) => nameOf(+i) + " — " + roles[i])
          .join(", "),
    );
    return true;
  }
}
function resolve() {
  if(s.g===9)return pkTimeout()
  clearTimeout(timeout);
  let { mode, g } = s,
    rows = [...answers],
    values = rows.map(([, a]) => a.v),
    tops = leaders(values),
    victim = alive().find((x) => x.name === tops[0]),
    detail = rows.map(([i, a]) => nameOf(i) + " — " + a.v).join(" • ");
  if (mode === "quiz" || mode === "number") {
    const previous=s.players.map(p=>p.score)
    let best = Math.min(...values.map((v) => Math.abs(+v - +correct)));
    for (let [i, { v, t }] of rows)
      player(i).score +=
        mode === "quiz"
          ? v === correct
            ? 500 + (limit ? Math.round(500 * (1 - t / limit)) : 0)
            : 0
          : Math.abs(+v - +correct) === best
            ? 2 + Number(+v === +correct)
            : 0;
    if(fastGame()){
     s.review={q:s.q,options:s.options,answer:correct}
     s.players.forEach((p,j)=>{p.delta=p.score-previous[j];p.streak=p.delta?p.streak+1:0;p.ms=answers.get(p.id)?.t??null;secret[p.id].time=p.ms})
    }
    return score("Ответ — "  + correct, detail || "Время вышло");
  }
  if (mode === "lie") {
    owners = Object.create(null);
    for (let [i, { v }] of rows)
      if (v !== "Пропуск") (owners[v] ??= []).push(i);
    return phase(
      "find",
      s.q,
      mix([correct, ...Object.keys(owners)]),
      30,
      "vote",
    );
  }
  if (mode === "find") {
    for (let [i, { v }] of rows)
      if (v === correct) player(i).score += 2;
      else owners[v].forEach((j) => player(j).score++);
    return score(
      "Правда — " + correct,
      Object.entries(owners)
        .map(([v, a]) => a.map(nameOf).join(", ") + " — " + v)
        .join(" • ") || "Никто не соврал",
    );
  }
  if (mode === "reveal") {
    for (let i of ids()) {
      let cards = secret[i].cards;
      if (cards.length)
        player(i).cards.push(
          cards.splice(Math.max(0, cards.indexOf(answers.get(i)?.v)), 1)[0],
        );
    }
    let winners = alive().filter((x) =>
      x.cards.at(-1)?.startsWith(s.crisis[2] + " · "),
    );
    if (winners.length === 1) s.shield = winners[0].id;
    return phase("vote", "Кого оставить за дверью?", [], 0, "vote");
  }
  if (mode === "jury")
    return finish(
      tops.length === 1 && tops[0] === "Виновен" ? "Виновен!" : "Оправдан!",
      nameOf(defendant) +
        " · За обвинение — " +
        values.filter((v) => v === "Виновен").length +
        " из " +
        values.length,
    );
  if (mode === "guess")
    return finish(
      values[0] === locationName ? "Шпион угадал и победил!" : "Шпион пойман!",
      nameOf(spy) + " · " + locationName,
    );
  if (mode === "night") {
    const targets = (r) =>
      rows.filter(([i]) => roles[i] === r).map(([, a]) => a.v);
    let t = leaders(targets("Мафия")),
      v = alive().find((x) => x.name === t[0]),
      cop = ids().find((i) => roles[i] === "Комиссар"),
      check = alive().find((x) => x.name === targets("Комиссар")[0]);
    if (cop && check)
      secret[cop].check =
        check.name + (roles[check.id] === "Мафия" ? " — мафия" : " — не мафия");
    let msg = "Ночь без потерь";
    if (v && t.length === 1 && !targets("Доктор").includes(v.name)) {
      v.out = true;
      msg = "Ночью выбыл игрок " + v.name;
    }
    if (!mafiaCheck(msg)) phase("vote", msg + ". Кого изгнать?", [], 0, "vote");
    return;
  }
  if (mode !== "vote") return;
  let tally = alive()
    .map((x) => x.name + " — " + values.filter((v) => v === x.name).length)
    .join(" • ");
  if (g === 5) {
    alive().forEach(
      (x) => (x.score += values.filter((v) => v === x.name).length),
    );
    return score(tops.join(", ") || "Все пропустили", tally);
  }
  if (g === 3) {
    if (tops.length === 1 && victim?.id === spy)
      return phase(
        "guess",
        "Последний шанс шпиона. Где мы?",
        locations,
        30,
        "ask",
      );
    return finish(
      "Шпион победил — " + nameOf(spy),
      locationName + " · " + tally,
    );
  }
  if(g===0&&tops.length!==1&&++s.revotes>=2){
    victim=pick(alive().filter(x=>x.id!==s.shield&&(!tops.length||tops.includes(x.name))))
    tops=[victim.name]
    tally="Повторная ничья. Жребий — "+victim.name+" • "+tally
  }
  if (g === 0 && tops.length !== 1) {
    s.detail = "Ничья. Обсудите и переголосуйте. " + tally;
    return phase("vote", "Повторное голосование", [], 0, "vote");
  }
  let msg = "Никто не выбыл";
  if (tops.length === 1) {
    victim.out = true;
    msg = "Выбывает " + victim.name;
  }
  if (g === 0 && ids().length <= Math.floor(s.players.length / 2))
    return finish("В бункере остались " + ids().map(nameOf).join(", "), tally);
  if (g === 7 && mafiaCheck(msg)) return;
  s.detail = tally;
  phase("result", msg);
}

// No-limit Hold'em. Only s leaves the room publicly. The shoe and pockets are private.
games.push(["Покер",2,"Техасский холдем с Лисом.","#ffd488",2,"У каждого 1 500 игровых фишек. Собери сильнейшую пятёрку из двух своих и пяти общих карт или вынуди соперников сбросить. Через 12 раздач побеждает лидер по фишкам."]);
const ranksPK=["Старшая карта","Пара","Две пары","Тройка","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш","Роял-флеш"];
const rankPK=c=>c%13+2;
function fivePK(a){
 const freq={};for(const c of a)freq[rankPK(c)]=(freq[rankPK(c)]||0)+1;
 const order=Object.keys(freq).map(Number).sort((a,b)=>freq[b]-freq[a]||b-a)
 const [hi,lo]=order, n=freq[hi],k=freq[lo],flush=a.every(c=>Math.floor(c/13)===Math.floor(a[0]/13))
 const straight=order.length===5&&(hi-order[4]===4?hi:hi===14&&lo===5?5:0)
 const cat=straight&&flush?(straight===14?9:8):n===4?7:n===3&&k===2?6:flush?5:straight?4:n===3?3:n===2&&k===2?2:n===2?1:0
 let score=cat
 for(let j=0;j<5;j++)score=score*15+(straight?(j?0:straight):order[j]||0)
 return {score,cat,cards:a}
}
function bestPK(a){
 let best=null
 function take(start,set){
  if(set.length===5){let v=fivePK(set);if(!best||v.score>best.score)best=v;return}
  for(let i=start;i<=a.length-5+set.length;i++)take(i+1,set.concat(a[i]))
 }
 take(0,[]);return best
}
function shufflePK(){
 let a=Array.from({length:52},(_,i)=>i),buf=new Uint32Array(1)
 for(let n=52;n>1;n--){
  let j
  if(typeof randomInt==="function")j=randomInt(n)
  else if(globalThis.crypto?.getRandomValues){do{crypto.getRandomValues(buf)}while(buf[0]>=Math.floor(4294967296/n)*n);j=buf[0]%n}
  else j=Math.floor(Math.random()*n)
  ;[a[n-1],a[j]]=[a[j],a[n-1]]
 }
 return a
}
const pkLive=()=>s.players.filter(p=>!p.folded)
const pkAfter=id=>{let i=s.players.findIndex(p=>p.id===id)+1;return s.players.slice(i).concat(s.players.slice(0,i))}
const pkPot=()=>s.players.reduce((n,p)=>n+p.paid,0)
function pkStart(){
 if(s.players.length<2)return
 s.r=0;s.max=12;s.button=pick(ids())
 for(let p of s.players){p.score=1500;p.out=false}
 pkRound()
}
function pkPay(p,amount){
 const n=Math.min(amount,p.score)
 p.score-=n;p.bet+=n;p.paid+=n
}
function pkRound(){
 clearTimeout(timeout)
 deck=shufflePK();secret={};answers=new Set()
 if(s.r)s.button=pkAfter(s.button).find(p=>p.score).id
 s.bb=20*2**Math.floor(s.r++/3)
 s.mode="poker";s.board=[];s.history=[];s.actor=0;s.maxBet=s.step=s.bb;s.stage=0
 s.wins=[];s.show=[];s.pots=[];s.pool=0;s.refund="";s.lastMove="Сдаю карты"
 for(let p of s.players){
  p.folded=p.out=!p.score;p.faced=null;p.paid=p.bet=p.won=0;p.move="";p.blind=""
  if(!p.out)secret[p.id]={hole:[deck.pop(),deck.pop()]}
 }
 const sb=alive().length===2?player(s.button):pkAfter(s.button).find(p=>p.score)
 const bb=pkAfter(sb.id).find(p=>p.score)
 pkPay(sb,s.bb/2);pkPay(bb,s.bb);sb.blind="МБ";bb.blind="ББ"
 s.history.push(sb.name+" · малый блайнд "+sb.bet,bb.name+" · большой блайнд "+bb.bet)
 pkAdvance(bb.id)
}
function pkChoices(id){
 if(!id||s.mode!=="poker"||s.actor!==id)return null
 const p=player(id), max=p.score+p.bet, more=pkLive().some(x=>x.id!==id&&x.score)
 const can=more&&max>s.maxBet&&(p.faced===null||s.maxBet-p.faced>=s.step)
 return {call:Math.min(p.score,Math.max(0,s.maxBet-p.bet)),min:can?Math.min(max,s.maxBet+s.step):0,max}
}
function pkAdvance(id){
 clearTimeout(timeout)
 s.actor=s.until=0
 if(pkLive().length<2)return pkSettle()
 const live=pkLive().filter(p=>p.score)
 if(live.length===1)s.maxBet=Math.max(...pkLive().map(p=>p.bet))
 let who=pkAfter(id).find(p=>!p.folded&&p.score&&(p.bet<s.maxBet||live.length>1&&p.faced===null))
 if(who){
  s.actor=who.id;s.turn++
  let turn=s.turn
  if(who.bot)timeout=setTimeout(()=>{if(s?.turn===turn&&s.mode==="poker")pkBot(who)},900+Math.random()*580)
  else if(typeof window==="undefined"){
   s.until=Date.now()+45000
   timeout=setTimeout(()=>{if(s?.turn===turn)pkTimeout()},45000)
  }
  return broadcast()
 }
 if(s.stage===3)return pkSettle()
 deck.pop()
 s.board.push(...deck.splice(-(!s.stage?3:1)))
 s.stage++;s.maxBet=0;s.step=s.bb
 s.lastMove=["","Флоп","Тёрн","Ривер"][s.stage]
 s.history.push(s.lastMove+" · банк "+pkPot())
 for(const p of s.players){p.bet=0;p.faced=null;if(!p.folded)p.move=""}
 pkAdvance(s.button)
}
function pkTimeout(){
 const c=pkChoices(s.actor)
 if(c)pkSubmit(s.actor,c.call?"f":"c")
}
function pkSubmit(i,v){
 let c=pkChoices(i)
 if(!c||typeof v!=="string")return
 let p=player(i)
 if(v==="f"){p.folded=true;p.move="Пас"}
 else if(v==="c"){
  pkPay(p,c.call);p.move=!p.score?"Олл-ин "+p.paid:c.call?"Колл "+c.call:"Чек"
 }else if(c.min&&/^r[0-9]{1,6}$/.test(v)){
  const target=Number(v.slice(1))
  if(target<c.min||target>c.max)return
  pkPay(p,target-p.bet)
  p.move=(!p.score?"Олл-ин ":s.maxBet?"Рейз до ":"Ставка ")+target
  s.step=Math.max(s.step,target-s.maxBet);s.maxBet=target
 }else return
 p.faced=s.maxBet
 s.lastMove=p.name+" · "+p.move;s.history.push(s.lastMove)
 pkAdvance(i)
}
function pkBot(p){
 const c=pkChoices(p.id), [a,b]=secret[p.id].hole
 const quality=s.stage?bestPK([a,b,...s.board]).cat:rankPK(a)===rankPK(b)?2:Math.min(rankPK(a),rankPK(b))>=9?1:0
 let chance=Math.random(),price=c.call/(pkPot()+c.call)
 let action="c"
 if(c.call&&chance<(quality>=2?.03:quality?.11:.26)+price*(quality>=2?.14:1.04))action="f"
 else if(c.min&&chance>0.95-Math.min(quality,4)*.06&&s.maxBet<=s.bb*5)action="r"+Math.min(c.max,Math.max(c.min,s.maxBet+Math.ceil(pkPot()*.38)))
 pkSubmit(p.id,action)
}
function pkSettle(){
 clearTimeout(timeout)
 s.actor=s.until=0
 const live=pkLive(), order=pkAfter(s.button)
 s.show=live.length===1?[]:live.map(p=>({id:p.id,hole:secret[p.id].hole,...bestPK([...secret[p.id].hole,...s.board])}))
 const values=new Map(s.show.map(x=>[x.id,x.score]))
 let lower=0
 for(const cap of [...new Set(s.players.map(p=>p.paid))].filter(Boolean).sort((a,b)=>a-b)){
  const paid=s.players.filter(p=>p.paid>=cap),amount=(cap-lower)*paid.length
  lower=cap
  if(paid.length===1){paid[0].score+=amount;s.refund=paid[0].name+" · возврат "+amount;continue}
  const eligible=order.filter(p=>!p.folded&&p.paid>=cap)
  const top=Math.max(...eligible.map(p=>values.get(p.id)||0))
  const winners=eligible.filter(p=>(values.get(p.id)||0)===top)
  if(!winners.length){for(let p of paid)p.score+=amount/paid.length;continue}
  winners.forEach((p,j)=>{let n=Math.floor(amount/winners.length)+(j<amount%winners.length?1:0);p.won+=n;p.score+=n})
  s.pots.push({amount,ids:winners.map(p=>p.id)})
 }
 s.pool=s.pots.reduce((a,b)=>a+b.amount,0)
 s.wins=s.players.filter(p=>p.won).sort((a,b)=>b.won-a.won).map(p=>p.id)
 for(const p of s.players)p.out=p.score===0
 s.mode=s.r>=s.max||alive().length<=1?"end":"result";s.turn++
 broadcast()
}

 s={g,mode:'lobby',turn:0,hot:false,players:[]}
 let seq=0,dead=false,changed=Date.now(),empty=0
 const clients=new Map(),keys=new Map([[0,randomUUID()]])
 function broadcast(){
 if(dead)return
 changed=Date.now()
 for(const [i,c] of clients){
 let active=s.mode!=='lobby'
 send(c,{lan:i===0&&c.local&&s.mode==='lobby'?interfaces():undefined,version:8,state:{...s,hostAway:!clients.has(0)},personal:active&&i?secret[i]:null,choices:active&&i?action(i):null,done:active&&answers.has(i),remaining:Math.max(0,(s.until||0)-Date.now()),code,me:i,key:keys.get(i)})
 }
 }
 function close(){
 dead=true;clearTimeout(timeout);rooms.delete(code);s=null
 for(let c of clients.values())reject(c,'Комната закрыта. Создайте новую партию.')
 clients.clear()
 }
 function drop(id){
 const c=clients.get(id);clients.delete(id);keys.delete(id);s.players=s.players.filter(x=>x.id!==id)
 if(c)reject(c,'Ты вышел из комнаты.')
 }
 function attach(c,m){
 let id
 if(m.kind==='create')id=0
 else if(m.kind==='resume'){
 id=[...keys].find(([,k])=>k===m.key)?.[0]
 if(id===undefined)return reject(c,'Сессия истекла. Войди по коду заново.')
 }else{
 if(s.mode!=='lobby')return reject(c,'Партия уже идёт. Дождись лобби.')
 if(s.players.length>=12)return reject(c,'Все 12 мест заняты.')
 let name=typeof m.nick==='string'?m.nick.trim().slice(0,18):''
 if(!name||name==='Пропустить'||s.players.some(x=>x.name.toLowerCase()===name.toLowerCase()))return reject(c,'Выбери другой ник.')
 id=++seq;keys.set(id,randomUUID());s.players.push({id,name,look:Number.isInteger(m.look)&&m.look>=0&&m.look<6?m.look:(id-1)%6})
 }
 const old=clients.get(id);clients.set(id,c);if(old)reject(old,'Игра открыта в другой вкладке.')
 if(id)player(id).offline=false
 empty=0
 c.once('close',()=>{
 if(dead||clients.get(id)!==c)return
 clients.delete(id)
 if(id)player(id).offline=true
 if(!clients.size)empty=Date.now()
 broadcast()
 })
 c.play=m=>{
 if(dead||clients.get(id)!==c)return
 if(m.kind==='leave'){if(!id)return close();if(s.mode==='lobby'){drop(id);broadcast()}else c.close();return}
 if(m.kind==='cheer'){
  if(id&&m.turn===s.turn&&Number.isInteger(m.v)&&m.v>=0&&m.v<4&&Date.now()-(c.lastCheer||0)>1400&&![3,7].includes(s.g)){
   c.lastCheer=Date.now()
   for(const socket of clients.values())send(socket,{cheer:m.v,id})
  }
  return
 }
 if(m.turn!==s.turn){broadcast();return}
 const l=s.mode==='lobby'
 if(id){
 if(m.kind==='answer'&&!l&&s.mode!=='end'&&s.mode!=='result')submit(id,m.v)
 return
 }
 switch(m.kind){
 case 'start':
 if(l&&!s.players.some(a=>a.offline)&&s.players.some(a=>!a.bot))start()
 return
 case 'pause':pauseShow();return
 case 'next':if(s.mode==='result')round();return
 case 'skip':if(s.g!==9&&!l&&!['result','end'].includes(s.mode))resolve();return
 case 'reset':
 clearTimeout(timeout);s={g:s.g,turn:s.turn+1,players:s.players.filter(x=>!x.offline).map(({id,name,bot,look})=>({id,name,bot,look})),mode:'lobby',hot:s.hot}
 for(let k of keys.keys())if(k&&!player(k))keys.delete(k)
 break
 case 'game':if(l&&Number.isInteger(m.v)&&games[m.v])s.g=m.v;break
 case 'hot':if(l)s.hot=!!m.v;break
 case 'remove':if(l&&Number.isInteger(m.v)&&player(m.v))drop(m.v);break
 case 'bot':if(l&&s.players.length<12){let id=++seq;let name='Бот №'+id;while(s.players.some(x=>x.name===name))name+='+';s.players.push({id,name,bot:true})}break
 default:return
 }
 broadcast()
 }
 broadcast()
 }
 return {attach,expire(now){if((empty&&now-empty>900000)||now-changed>14400000)close()}}
}
const wss=new WebSocketServer({server,path:'/play',maxPayload:4096,verifyClient:({origin,req})=>!!origin&&(['https://'+req.headers.host,'http://'+req.headers.host,'https://linkk1111.github.io',...(process.env.ORIGINS||'').split(',')].includes(origin))})
wss.on('connection',(c,req)=>{
 c.local=/^(localhost|127[.]0[.]0[.]1|\[::1\])(:\d+)?$/i.test(req.headers.host)&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)

 c.on('error',()=>c.terminate());c.live=true;c.on('pong',()=>c.live=true)
 let windowStart=Date.now(),count=0
 const hello=setTimeout(()=>{if(!c.play)c.close()},10000)
 c.once('close',()=>clearTimeout(hello))
 c.on('message',raw=>{
 if(c.readyState!==1)return
 if(Date.now()-windowStart>10000){windowStart=Date.now();count=0}
 if(++count>80)return reject(c,'Слишком много действий. Войди снова.')
 let m;try{m=JSON.parse(raw)}catch{return c.close()}
 if(!m||typeof m!=='object')return
 if(m.kind==='ping')return send(c,{pong:true})
 if(c.play)return c.play(m)
 if(m.kind==='create'){
 if(rooms.size>=200||!Number.isInteger(m.g)||m.g<0||m.g>9)return reject(c,'Не удалось создать комнату. Попробуй позже.')
 let code;do{code=String(randomInt(100000,1000000))}while(rooms.has(code))
 const room=roomFactory(code,m.g);rooms.set(code,room);room.attach(c,m)
 }else if(['join','resume'].includes(m.kind)&&rooms.has(m.code))rooms.get(m.code).attach(c,m)
 else reject(c,'Комната не найдена. Проверь код и адрес сервера.')
 })
})
setInterval(()=>{for(let c of wss.clients){if(!c.live)c.terminate();else{c.live=false;c.ping()}}for(let room of rooms.values())room.expire(Date.now())},20000)
const os=require('node:os')
function interfaces(){
 let list=[]
 try{
 for(let [name,net] of Object.entries(os.networkInterfaces()))for(let ip of net){
  const a=ip.address
  if(!['IPv4',4].includes(ip.family)||ip.internal||!(/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(a)))continue
  const virtual=/vmware|virtual|vbox|vpn|utun|usbpcap|host.only|tap|tailscale|docker|br-|veth|wsl|hyper-v|zerotier|hamachi/i.test(name)||a==='192.168.56.1'
  list.push({url:'http://'+a+':'+server.address().port,name,rank:(virtual?-50:0)+(/wi-?fi|wlan|беспровод|^en0$|^wl/i.test(name)?15:/ethernet|^en/i.test(name)?6:0)+(a.startsWith('192.168.')?4:0)})
 }
 }catch{}
 return list.sort((a,b)=>b.rank-a.rank)
}
let tries=0
server.on('error',e=>{
 if(e.code==='EADDRINUSE'&&tries<10&&!process.env.PORT)return server.listen(port+(++tries),'0.0.0.0')
 console.error('Ошибка запуска',e.message)
 process.exit(1)
})
server.on('listening',()=>{
 const here='http://localhost:'+server.address().port+'/'
 console.log('ДИЧЬ! 8  •  Этот компьютер  '+here)
 for(const it of interfaces())console.log(it.name+'  '+it.url+'/')
 console.log('Оставь окно открытым до конца игры. Для остановки нажми Ctrl+C.')
 if(process.argv.includes('--open')){
 const [cmd,...args]=process.platform==='darwin'?['open',here]:process.platform==='win32'?['cmd','/c','start','',here]:['xdg-open',here]
 const child=require('node:child_process').spawn(cmd,args,{stdio:'ignore',detached:true})
 child.on('error',()=>console.log('Открой в браузере '+here));child.unref()
 }
})
server.listen(port,'0.0.0.0')
