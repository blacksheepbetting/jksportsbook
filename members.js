(() => {
  'use strict';

  const signupTab = document.querySelector('#tab-signup');
  const loginTab = document.querySelector('#tab-login');
  const signupPanel = document.querySelector('#signup-panel');
  const loginPanel = document.querySelector('#login-panel');
  const title = document.querySelector('#account-title');
  const notice = document.querySelector('#preview-notice');

  function showPanel(mode) {
    const signup = mode === 'signup';
    signupTab.classList.toggle('active', signup);
    loginTab.classList.toggle('active', !signup);
    signupTab.setAttribute('aria-selected', String(signup));
    loginTab.setAttribute('aria-selected', String(!signup));
    signupPanel.hidden = !signup;
    loginPanel.hidden = signup;
    title.textContent = signup ? 'Create your account.' : 'Welcome back.';
    notice.textContent = 'Account preview: this form is not connected and will not save or send your information.';
  }

  signupTab.addEventListener('click', () => showPanel('signup'));
  loginTab.addEventListener('click', () => showPanel('login'));
  document.querySelectorAll('.account-form').forEach(form => {
    form.addEventListener('submit', event => {
      event.preventDefault();
      notice.textContent = 'This is a design preview only. No information was saved or sent. Account setup will be enabled after the secure member service is connected.';
    });
  });
  document.querySelector('#reset-password').addEventListener('click', () => {
    notice.textContent = 'Password reset will be available when the secure member service is connected. No email was sent.';
  });
  showPanel('signup');
})();
