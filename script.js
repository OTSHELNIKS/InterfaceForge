const bookingForm = document.querySelector('#booking-form');
const formMessage = document.querySelector('#form-message');

bookingForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!bookingForm.reportValidity()) return;

  const name = bookingForm.elements.name.value.trim();
  const service = bookingForm.elements.service.value;
  formMessage.replaceChildren();
  formMessage.classList.add('success');

  const note = document.createElement('span');
  note.textContent = `Спасибо${name ? `, ${name}` : ''}! Онлайн-отправка пока не подключена. Позвоните, чтобы подтвердить запись${service ? ` на услугу «${service}»` : ''}: `;
  const call = document.createElement('a');
  call.href = 'tel:+74953279312';
  call.textContent = '+7 495 327-93-12';
  formMessage.append(note, call);
});

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    const target = document.querySelector(link.getAttribute('href'));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.replaceState(null, '', link.getAttribute('href'));
  });
});
