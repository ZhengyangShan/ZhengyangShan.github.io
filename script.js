const header = document.querySelector('.site-header');
const menu = document.getElementById('navToggle');
const nav = document.getElementById('siteNav');
const theme = document.getElementById('themeToggle');
const links = Array.from(nav.querySelectorAll('a'));
const sections = links.map(link => document.querySelector(link.hash));

document.getElementById('year').textContent = new Date().getFullYear();

// Theme changes also work when the browser blocks local storage.
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  theme.setAttribute('aria-pressed', String(dark));
  theme.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
}

let savedDark = false;
try {
  savedDark = localStorage.getItem('prefers-dark') === 'true';
} catch { /* Keep the default theme. */ }

setTheme(savedDark);
function changeTheme() {
  const dark = !document.documentElement.classList.contains('dark');
  setTheme(dark);
  try {
    localStorage.setItem('prefers-dark', String(dark));
  } catch { /* Apply only to this page. */ }
}

theme.hidden = false;
theme.addEventListener('click', changeTheme);

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}

menu.hidden = false;
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
nav.addEventListener('click', () => setMenu(false));
document.addEventListener('click', event => {
  if (!menu.contains(event.target) && !nav.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
  if (!header.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
window.matchMedia('(max-width: 56em)').addEventListener('change', () => setMenu(false));

// Track the visible section, including short sections that share the last screen.
let currentLink;
function updateSection() {
  header.classList.toggle('scrolled', window.scrollY > 4);
  const marker = header.offsetHeight + 64;
  let index = 0;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top <= marker) index = i;
  });

  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
    const target = links.findIndex(link => link.hash === location.hash);
    index = target >= index ? target : links.length - 1;
  }

  if (currentLink === links[index]) return;
  currentLink?.removeAttribute('aria-current');
  currentLink = links[index];
  currentLink.setAttribute('aria-current', 'location');
}

window.addEventListener('scroll', updateSection, { passive: true });
window.addEventListener('resize', updateSection);
window.addEventListener('hashchange', updateSection);
document.addEventListener('toggle', updateSection, true);
updateSection();

// Keep native details semantics, including keyboard and no-script operation.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Follow the sheep home for a small constellation above the sea.
const constellation = document.querySelector('.constellation');
let hideStars;
document.querySelector('.brand').addEventListener('click', () => {
  clearTimeout(hideStars);
  constellation.classList.add('visible');
  hideStars = setTimeout(() => constellation.classList.remove('visible'), 4400);
});

for (const details of document.querySelectorAll('.paper-tools details')) {
  const body = details.querySelector('.abstract-text');
  let animation;
  let closing;
  details.querySelector('summary').addEventListener('click', event => {
    if (reducedMotion.matches || !body.animate) return;
    event.preventDefault();
    if (animation) {
      closing = !closing;
      animation.reverse();
      return;
    }

    closing = details.open;
    details.open = true;
    animation = body.animate([
      { height: '0px', marginBlock: '0px', opacity: 0 },
      { height: body.scrollHeight + 'px', opacity: 1 }
    ], { duration: 260, easing: 'ease-in-out', direction: closing ? 'reverse' : 'normal' });
    animation.onfinish = () => {
      details.open = !closing;
      animation = null;
      updateSection();
    };
  });
}

// Animate each section on entry without ever hiding content while waiting for JS.
if (window.IntersectionObserver && !reducedMotion.matches) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('arrived');
      reveal.unobserve(entry.target);
    }
  });
  for (const element of document.querySelectorAll('.bio > div, .news, .section-heading, article, .entry')) {
    reveal.observe(element);
  }
}
