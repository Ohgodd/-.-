import { useEffect } from 'react'
import Registration, { AuthMenu } from './Registration.jsx'
import Cabinet from './Cabinet.jsx'

const nav = [
  ['О проекте', '/about'], ['Как это работает', '/how-it-works'],
  ['Направления', '/directions'], ['Команда', '/team'], ['База знаний', '/knowledge'], ['FAQ', '/faq'],
]
const paths = {
  arrow: <><path d="M4 12h16M14 6l6 6-6 6" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  heart: <path d="M20.8 4.7a5.5 5.5 0 0 0-7.8 0L12 5.8l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.5a5.5 5.5 0 0 0 0-7.8Z" />,
  people: <><circle cx="10" cy="7" r="3.5" /><path d="M3 21v-3a7 7 0 0 1 14 0v3ZM17 4a3.5 3.5 0 0 1 0 7M19 14a5 5 0 0 1 3 4v3" /></>,
  cap: <><path d="m2 8 10-5 10 5-10 5ZM5 10v7q7 6 14 0v-7M22 8v8" /></>,
  shield: <path d="M12 2c3 3 6 4 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6c3 0 6-1 9-4Z" />,
  file: <><path d="M6 2h9l5 5v15H4V2h2ZM14 2v6h6M8 12h8M8 16h5" /></>,
  edit: <><path d="M13 3H4v18h14v-6M8 8h4M8 12h2m1 5 2-5 7-7 3 3-7 7-5 2Z" /></>,
  check: <><path d="M5 2h10l5 5v15H5ZM14 2v6h6m-12 7 3 3 6-6" /></>,
  bank: <><path d="m2 8 10-6 10 6ZM3 22h18M4 19h16M6 11v6m6-6v6m6-6v6" /></>,
  scales: <><path d="M12 2v19M7 22h10M3 6h18M6 6 2 16h8L6 6Zm12 0-4 10h8L18 6Z" /></>,
  chat: <><path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-1l-6 3 2-6a9 9 0 1 1 17-5Z" /><path d="M7 11h.01M12 11h.01M17 11h.01" /></>,
  book: <><path d="M12 5v17M2 3c4-1 7 0 10 2 3-2 6-3 10-2v16c-4-1-7 0-10 2-3-2-6-3-10-2Z" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 3" /></>,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m2 5 10 8L22 5" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
}
function Icon({ name = 'arrow', className = '' }) {
  return <svg className={`icon ${className}`} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.file}</svg>
}
function IconBox({ name, className = '' }) { return <span className={`icon-box ${className}`}><Icon name={name} /></span> }
function Button({ children = 'Получить консультацию', outline = false, arrow = true, href, className = '' }) {
  href ||= children === 'Получить консультацию' ? '/dashboard/applications/new' : children === 'Стать волонтёром' ? '/register?role=volunteer' : undefined
  const content = <>{children}{arrow && <Icon />}</>
  const classes = `button ${outline ? 'button-outline' : 'button-primary'} ${className}`
  return href ? <a href={href} className={classes}>{content}</a> : <button type="button" className={classes}>{content}</button>
}
function Badge({ icon = 'heart', children }) { return <div className="badge"><Icon name={icon} /><span>{children}</span></div> }
function Logo() { return <a className="brand" href="/" aria-label="ИМЮ.РФ — главная"><img src="/images/logo.webp" alt="" /><span><strong>ИМЮ.РФ</strong><small>Инициатива молодых юристов</small></span></a> }
function Header() {
  return <header className="header shell"><Logo /><nav aria-label="Основная навигация">{nav.map(([title, href]) => <a key={href} href={href} aria-current={location.pathname === href ? 'page' : undefined}>{title}</a>)}</nav><div className="header-actions"><button className="search-button" aria-label="Поиск" type="button"><Icon name="search" /></button><AuthMenu /><Button className="header-consult" /></div></header>
}
const directions = [
  ['house', 'Жилищные вопросы', 'Права на жильё, ЖКХ, перепланировки, выселение и другие ситуации.'],
  ['family', 'Семейное право', 'Брак, развод, алименты, опека над детьми и наследство.'],
  ['work', 'Трудовое право', 'Права работников, увольнение, трудовые споры и восстановление на работе.'],
  ['coins', 'Социальные выплаты', 'Пособия, льготы, субсидии и меры социальной поддержки.'],
  ['cart', 'Права потребителей', 'Возврат товаров, некачественные услуги, защита ваших прав в магазинах и онлайн.'],
  ['property', 'Налоги и имущество', 'Налоговые вопросы, имущественные споры, декларации и вычеты.'],
]
const members = [
  ['anna', 'Анна Соколова', 'Студент-юрист', 'МГЮА им. О.Е. Кутафина', '4 курс', '120+'],
  ['daniil', 'Даниил Кузнецов', 'Студент-юрист', 'СПбГУ', '3 курс', '80+'],
  ['maria', 'Мария Ильина', 'Студент-юрист', 'НИУ ВШЭ', '4 курс', '100+'],
  ['alexey', 'Алексей Воронов', 'Наставник проекта', 'Юрист, к.ю.н.', '10+ лет опыта', '500+'],
]
const articles = [
  ['article-house', 'Наследство', 'Как оформить наследство', 'Пошаговая инструкция: какие документы нужны, сроки и возможные сложности.', '8'],
  ['article-family', 'Социальные выплаты', 'Какие пособия доступны семьям с детьми', 'Обзор основных выплат, условия получения и необходимые документы.', '6'],
  ['article-work', 'Трудовые права', 'Как правильно уволиться с работы', 'Ваши права при увольнении, выплаты, что делать в случае нарушений со стороны работодателя.', '7'],
]
function Home() {
  return <main>
    <section className="hero shell">
      <div className="hero-art" role="img" aria-label="Молодые юристы у здания университета" />
      <div className="hero-copy">
        <Badge>Бесплатная юридическая помощь для граждан России</Badge>
        <h1>Бесплатная<br />юридическая помощь<br /><span className="gradient-text">становится доступнее</span></h1>
        <p className="hero-description">ИМЮ.РФ объединяет студентов юридических факультетов,<br className="desktop-break" /> наставников и граждан, чтобы помогать решать правовые<br className="desktop-break" /> вопросы быстро, понятно и бесплатно.</p>
        <div className="hero-buttons"><Button /><Button outline arrow={false}>Стать волонтёром</Button></div>
        <div className="hero-benefits">
          <div><IconBox name="people" /><span>Бесплатно<br /> для граждан</span></div>
          <div><IconBox name="cap" /><span>Консультации студентов<br /> под руководством<br /> наставников</span></div>
          <div><IconBox name="heart" /><span>Правовое просвещение<br /> и социальная миссия</span></div>
        </div>
      </div>
    </section>
    <section className="stats shell panel" aria-label="Проект в цифрах">
      {[['file', '10 000+', <>консультаций<br />проведено</>], ['people', '5 000+', <>граждан<br />получили помощь</>], ['bank', '40+', <>вузов-партнёров</>], ['scales', '12', <>направлений<br />права</>]].map(([icon, value, label]) => <div className="stat" key={value}><IconBox name={icon} /><div><strong className="gradient-text">{value}</strong><p>{label}</p></div></div>)}
    </section>
    <section className="how section shell">
      <div className="section-intro illustrated how-intro">
        <div className="section-art how-art" />
        <Badge icon="scales">Просто, понятно, бесплатно</Badge>
        <h2>Как это <span className="gradient-text">работает</span></h2>
        <p>Вы получаете бесплатную юридическую помощь<br className="desktop-break" /> от студентов-юристов под руководством опытных<br className="desktop-break" /> наставников. Это быстро, удобно и надёжно.</p>
      </div>
      <div className="steps grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          ['edit', 'Опишите ситуацию', 'Заполните простую форму и при необходимости прикрепите документы.'],
          ['people', 'Студент-юрист изучает вопрос', 'Ваше обращение передаётся студенту-юристу под руководством опытного наставника.'],
          ['check', 'Получаете понятный ответ', 'Вы получаете рекомендации и план дальнейших действий в понятной и доступной форме.'],
        ].map(([icon, title, text], i) => <article className="step panel" key={title}><IconBox name={icon} /><span className="step-number">{i + 1}</span><div><h3>{title}</h3><p>{text}</p></div>{i < 2 && <Icon className="step-arrow" />}</article>)}
      </div>
    </section>
    <section className="directions section shell">
      <h2>Направления <span className="gradient-text">помощи</span></h2>
      <p className="section-description">Мы помогаем по самым востребованным правовым вопросам. Если не нашли свою ситуацию — напишите нам и мы подскажем.</p>
      <div className="direction-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {directions.map(([img, title, text]) => <article className="direction panel" key={img}><img src={`/images/${img}.webp`} alt="" loading="lazy" /><div><h3>{title}</h3><p>{text}</p></div><button className="round-arrow" type="button" aria-label={title}><Icon /></button></article>)}
      </div>
      <div className="consult-banner panel"><IconBox name="chat" /><h3>Не нашли свою ситуацию?<br /><span className="gradient-text">Получите консультацию</span></h3><p>Наши специалисты подскажут,<br /> можем ли мы помочь в вашем случае<br /> и предложат возможные решения.</p><Button /></div>
    </section>
    <section className="trust section shell">
      <div className="section-intro illustrated trust-intro"><div className="section-art trust-art" /><Badge icon="shield">Надёжность и эффективность</Badge><h2>Почему нам <span className="gradient-text">доверяют</span></h2><p>Тысячи граждан уже получили понятную и доступную<br className="desktop-break" /> юридическую помощь. Мы объединяем знания, опыт<br className="desktop-break" /> и неравнодушие, чтобы сделать право ближе к людям.</p></div>
      <div className="trust-grid grid grid-cols-1 md:grid-cols-3 gap-4">
        <article className="trust-card panel"><IconBox name="people" /><div><h3>Бесплатно<br /><span>для граждан</span></h3><p>Мы предоставляем юридическую помощь бесплатно, чтобы право было доступно каждому, независимо от финансовых возможностей.</p></div></article>
        <article className="trust-card panel"><IconBox name="cap" /><div><h3>Консультации студентов<br /><span>под руководством наставников</span></h3><p>Вопросы граждан изучают студенты юридических факультетов под руководством опытных юристов и преподавателей. Вы получаете качественную и проверенную помощь.</p></div></article>
        <article className="trust-card panel"><IconBox name="shield" /><div><h3>Понятно, безопасно<br /><span>и с социальной миссией</span></h3><p>Мы говорим простым языком, бережно относимся к вашим данным и работаем ради более справедливого общества, где каждый знает и может защищать свои права.</p></div></article>
      </div>
    </section>
    <section className="team section shell">
      <div className="team-title"><div><Badge icon="people">Люди, которые делают проект возможным</Badge><h2>Наша <span className="gradient-text">команда</span></h2></div><Button outline href="/team">Вся команда</Button></div>
      <p className="section-description">Студенты, наставники и эксперты, объединённые общей целью — делать юридическую помощь доступной для всех.</p>
      <div className="team-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">{members.map(([img, name, role, school, year, count]) => <article className="member panel" key={img}><img src={`/images/${img}.webp`} alt={name} loading="lazy" /><div className="member-info"><h3>{name}</h3><strong className="member-role">{role}</strong><p>{school}<br />{year}</p><div className="member-count"><Icon name={img === 'alexey' ? 'cap' : 'chat'} /><span><strong>{count}</strong><small>{img === 'alexey' ? 'студентов под его руководством' : 'консультаций проведено'}</small></span></div></div></article>)}</div>
      <div className="join-banner panel"><div><Badge>Вместе делаем право доступнее</Badge><h3>Присоединяйтесь<br />к <span className="gradient-text">нашей команде</span></h3></div><p>Станьте волонтёром, если вы студент-юрист,<br />или узнайте больше о проекте, если хотите<br />поддержать нашу миссию.</p><div className="join-buttons"><Button>Стать волонтёром</Button><Button outline arrow={false} href="/about">Узнать о проекте</Button></div></div>
    </section>
    <section className="knowledge section shell">
      <div className="section-intro illustrated knowledge-intro"><div className="section-art knowledge-art" /><Badge icon="book">Полезные материалы</Badge><h2>База <span className="gradient-text">знаний</span></h2><p>Простые и понятные материалы о праве для граждан.</p><div className="knowledge-search"><Icon name="search" /><input aria-label="Поиск по базе знаний" placeholder="Поиск по статьям, темам и ситуациям..." /><Button arrow={false}>Найти</Button></div></div>
      <div className="article-grid grid grid-cols-1 md:grid-cols-3 gap-3">{articles.map(([img, category, title, text, time]) => <article className="article panel" key={img}><img src={`/images/${img}.webp`} alt={category} loading="lazy" /><div className="article-content"><span className="article-tag">{category}</span><h3>{title}</h3><p>{text}</p><div className="article-bottom"><span><Icon name="clock" />{time} мин. чтения</span><button className="round-arrow" type="button" aria-label={`Читать: ${title}`}><Icon /></button></div></div></article>)}</div>
    </section>
    <section className="faq section shell"><div><Badge icon="chat">Ответы на главные вопросы</Badge><h2>Частые <span className="gradient-text">вопросы</span></h2><p>Здесь мы собрали ответы на самые популярные<br className="desktop-break" /> вопросы о работе нашего проекта.</p></div><div className="faq-grid">{['Как получить бесплатную консультацию?', 'Можно ли прикрепить документы к обращению?', 'Кто рассматривает моё обращение?', 'Как стать волонтёром проекта?', 'Сколько времени занимает консультация?', 'В каких случаях могут отказать в консультации?'].map(text => <button type="button" className="faq-question panel" key={text}>{text}<span><Icon name="chevron" /></span></button>)}</div></section>
    <section className="contact-banner shell panel"><div><h2>Нужна помощь <span className="gradient-text">прямо сейчас?</span></h2><p>Опишите свою ситуацию — наши специалисты помогут<br className="desktop-break" /> разобраться и подскажут возможные решения.</p><div className="contact-buttons"><Button /><Button outline arrow={false}>Стать волонтёром</Button></div></div></section>
  </main>
}
function Footer() { return <footer className="footer shell"><div className="footer-grid"><div className="footer-brand"><Logo /><p>Делаем юридическую помощь доступной<br />для каждого гражданина России.</p></div><div><h4>О проекте</h4>{nav.slice(1).map(([title, href]) => <a href={href} key={href}>{title}</a>)}</div><div><h4>Помощь</h4>{['Получить консультацию', 'Стать волонтёром', 'Для вузов', 'Для партнёров'].map((text, i) => <a href={['/consultation','/volunteer','/universities','/partners'][i]} key={text}>{text}</a>)}</div><div className="footer-contacts"><h4>Контакты</h4><span><Icon name="mail" />info@имю.рф</span><span><Icon name="pin" />г. Воронеж</span><div className="socials"><span>➤</span><span>ᴠκ</span><span>▶</span></div></div><div><h4>Правовая информация</h4><a href="/terms">Пользовательское соглашение</a><a href="/privacy">Политика конфиденциальности</a><a href="/personal-data">Обработка персональных данных</a><a href="/sitemap">Карта сайта</a></div></div><div className="footer-bottom"><span>© 2024 ИМЮ.РФ. Все права защищены.</span><span>Знание. Люди. Общество. Возможности.</span></div></footer> }
const pageNames = Object.fromEntries([...nav.map(([name, path]) => [path, name]), ['/consultation', 'Получить консультацию'], ['/volunteer', 'Стать волонтёром'], ['/universities', 'Для вузов'], ['/partners', 'Для партнёров'], ['/terms', 'Пользовательское соглашение'], ['/privacy', 'Политика конфиденциальности'], ['/personal-data', 'Обработка персональных данных'], ['/sitemap', 'Карта сайта']])
function PublicSite() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const isHome = path === '/'
  useEffect(() => { document.title = isHome ? 'ИМЮ.РФ — бесплатная юридическая помощь' : `${pageNames[path] || 'Страница'} — ИМЮ.РФ` }, [isHome, path])
  return <div className="site"><Header />{isHome ? <Home /> : <main className="placeholder shell"><div className="placeholder-card panel"><IconBox name="scales" /><Badge icon="shield">{pageNames[path] || 'Новая страница'}</Badge><h1>Сайт <span className="gradient-text">строится</span></h1><p>Подождите… Мы готовим эту страницу.</p><Button href="/" outline>На главную</Button></div></main>}<Footer /></div>
}

function App() {
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return <Cabinet />
  return path === '/register' || path === '/login' ? <Registration login={path === '/login'} /> : <PublicSite />
}

export default App
