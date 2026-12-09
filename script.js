
// Пословное проявление текста со снятием размытия (Word-by-word Scroll Reveal)
function initWordReveal() {
    const targetSelectors = [
        '.hero-subtitle',
        '.about-text p',
        '.services-subtitle',
        '.showcase-subtitle',
        '.gear-subtitle',
        '.reviews-subtitle',
        '.gallery-subtitle',
        '.faq-subtitle',
        '.booking-desc',
        '.daw-promo-desc'
    ];

    const targets = document.querySelectorAll(targetSelectors.join(','));

    targets.forEach(el => {
        if (el.dataset.srInitialized) return;
        el.dataset.srInitialized = 'true';
        el.classList.add('sr-text');

        let wordCount = 0;

        function processNode(node) {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node.textContent;
                const tokens = text.split(/(\s+)/);
                const fragment = document.createDocumentFragment();

                tokens.forEach(token => {
                    if (!token) return;
                    if (/^\s+$/.test(token)) {
                        fragment.appendChild(document.createTextNode(token));
                    } else {
                        const span = document.createElement('span');
                        span.className = 'sr-word';
                        span.style.setProperty('--w-idx', wordCount++);
                        span.textContent = token;
                        fragment.appendChild(span);
                    }
                });

                if (node.parentNode) {
                    node.parentNode.replaceChild(fragment, node);
                }
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const childNodes = Array.from(node.childNodes);
                childNodes.forEach(child => processNode(child));
            }
        }

        const childNodes = Array.from(el.childNodes);
        childNodes.forEach(child => processNode(child));
    });
}

// Эффект светового луча за курсором (Spotlight Card) с кэшем rect и rAF-троттлингом
function initSpotlightCards() {
    const cards = document.querySelectorAll('.card-spotlight, .service-card');
    cards.forEach(card => {
        let rect = null;
        let rafPending = false;
        let lastX = 0;
        let lastY = 0;
        card.addEventListener('mouseenter', () => {
            rect = card.getBoundingClientRect();
            card.style.setProperty('--spotlight-color', 'rgba(199, 125, 255, 0.22)');
        }, { passive: true });
        card.addEventListener('mouseleave', () => {
            rect = null;
        }, { passive: true });
        card.addEventListener('mousemove', (e) => {
            if (!rect) rect = card.getBoundingClientRect();
            lastX = e.clientX - rect.left;
            lastY = e.clientY - rect.top;
            if (rafPending) return;
            rafPending = true;
            requestAnimationFrame(() => {
                rafPending = false;
                card.style.setProperty('--mouse-x', `${lastX}px`);
                card.style.setProperty('--mouse-y', `${lastY}px`);
            });
        }, { passive: true });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    // 0. РРЅРёС†РёР°Р»РёР·Р°С†РёСЏ РїРѕСЃР»РѕРІРЅРѕРіРѕ РїСЂРѕСЏРІР»РµРЅРёСЏ С‚РµРєСЃС‚Р°
    initWordReveal();

    // 0.1 РРЅРёС†РёР°Р»РёР·Р°С†РёСЏ РєР°СЂС‚РѕС‡РµРє СЃ СЌС„С„РµРєС‚РѕРј Spotlight
    initSpotlightCards();

    // 1. РђРЅРёРјР°С†РёСЏ СЌР»РµРјРµРЅС‚РѕРІ РїСЂРё СЃРєСЂРѕР»Р»Рµ (РєР°Р¶РґС‹Р№ СЂР°Р· РїСЂРё РїРѕСЏРІР»РµРЅРёРё)
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
            } else {
                // РЈР±РёСЂР°РµРј РєР»Р°СЃСЃ, С‡С‚РѕР±С‹ Р°РЅРёРјР°С†РёСЏ РїРѕРІС‚РѕСЂСЏР»Р°СЃСЊ РїСЂРё РІРѕР·РІСЂР°С‚Рµ РЅР° СЃРµРєС†РёСЋ
                entry.target.classList.remove('is-visible');
            }
        });
    }, { threshold: 0.1, rootMargin: "0px 0px -50px 0px" });

    document.querySelectorAll('.animate-on-scroll').forEach((el) => {
        observer.observe(el);
    });

    // 1.1 3D OPTION WHEEL РќРђР’РР“РђР¦РРЇ
    const wheelNav = document.getElementById('side-option-wheel');
    const wheelItems = wheelNav ? Array.from(wheelNav.querySelectorAll('.ow-item')) : [];
    const sections = Array.from(document.querySelectorAll('.scroll-section'));

    if (wheelNav && wheelItems.length > 0) {
        const n = wheelItems.length;
        const rowH = 40;
        const tilt = 8.5;
        const curve = 0.75;
        const blur = 1.6;
        const fade = 0.28;
        const minOpacity = 0.1;
        const smoothing = 220; // ms
        const mirror = -1; // right side
        const tiltRad = (tilt * Math.PI) / 180;
        const R = tiltRad > 0.0005 ? rowH / tiltRad : 0;

        let cur = 0;
        let target = 0;
        let rafId = null;
        let lastTime = 0;
        let selectedIndex = 0;
        let lastTickTime = 0;
        let audioCtx = null;

        function playTick() {
            try {
                const now = performance.now();
                if (now - lastTickTime < 80) return;
                lastTickTime = now;

                if (!audioCtx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    if (AC) audioCtx = new AC();
                }
                if (!audioCtx) return;
                if (audioCtx.state === 'suspended') audioCtx.resume();

                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                const t = audioCtx.currentTime;

                osc.type = 'sine';
                osc.frequency.setValueAtTime(1400, t);
                osc.frequency.exponentialRampToValueAtTime(320, t + 0.022);

                gain.gain.setValueAtTime(0.035, t);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

                osc.connect(gain);
                gain.connect(audioCtx.destination);

                osc.start(t);
                osc.stop(t + 0.022);
            } catch (e) {}
        }

        const focusIndicator = wheelNav.querySelector('.ow-focus-indicator');
        function updateFocusIndicatorWidth(index) {
            if (!focusIndicator) return;
            const activeItem = wheelItems[index];
            if (!activeItem) return;
            const contentWidth = activeItem.offsetWidth;
            if (contentWidth > 0) {
                const pillWidth = Math.max(76, Math.ceil(contentWidth + 24));
                focusIndicator.style.width = `${pillWidth}px`;
            }
        }

        function runFrame(now) {
            if (!lastTime) lastTime = now;
            const dt = Math.min((now - lastTime) / 1000, 0.05);
            lastTime = now;

            const tau = smoothing / 1000;
            const k = 1 - Math.exp(-dt / tau);

            let next = cur + (target - cur) * k;
            const settled = Math.abs(target - next) < 0.001;
            if (settled) next = target;
            cur = next;

            // Check if active rounded index changed
            const nearest = Math.round(cur);
            if (nearest !== selectedIndex) {
                selectedIndex = nearest;
                updateFocusIndicatorWidth(selectedIndex);
                playTick();
            }

            for (let i = 0; i < n; i++) {
                const el = wheelItems[i];
                if (!el) continue;
                const d = i - cur;
                const dist = Math.abs(d);

                let x = 0;
                let y = d * rowH;
                let rot = 0;

                if (R > 0) {
                    const ang = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, d * tiltRad));
                    y = R * Math.sin(ang);
                    x = -mirror * R * (1 - Math.cos(ang)) * curve;
                    rot = (mirror * ang * 180) / Math.PI;
                }

                const isSelected = nearest === i;
                if (isSelected && !el.classList.contains('active')) {
                    el.classList.add('active');
                    el.setAttribute('aria-current', 'location');
                } else if (!isSelected && el.classList.contains('active')) {
                    el.classList.remove('active');
                    el.removeAttribute('aria-current');
                }

                el.style.transform = `translate3d(${x.toFixed(2)}px, calc(${y.toFixed(2)}px - 50%), 0) rotate(${rot.toFixed(3)}deg)`;
                el.style.opacity = Math.max(minOpacity, 1 - dist * fade).toFixed(3);
                el.style.filter = blur > 0 && dist > 0.15 ? `blur(${Math.min(dist * blur, 6).toFixed(2)}px)` : 'none';
                el.style.pointerEvents = dist > 3.6 ? 'none' : 'auto';
            }

            if (!settled) {
                rafId = requestAnimationFrame(runFrame);
            } else {
                rafId = null;
            }
        }

        function setWheelTarget(val) {
            val = Math.max(0, Math.min(n - 1, val));
            target = val;
            if (rafId == null) {
                lastTime = performance.now();
                rafId = requestAnimationFrame(runFrame);
            }
        }

        // Render initial frame immediately
        runFrame(performance.now());
        updateFocusIndicatorWidth(selectedIndex);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => updateFocusIndicatorWidth(selectedIndex));
        }

        // Click on wheel item -> scroll page to section
        wheelItems.forEach((item, idx) => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                setWheelTarget(idx);
                const href = item.getAttribute('href');
                if (href) {
                    if (href === '#gallery') {
                        wheelNav.classList.add('nav-transparent');
                    } else {
                        wheelNav.classList.remove('nav-transparent');
                    }
                    const sec = document.querySelector(href);
                    if (sec) {
                        if (window.__waveScrollToSection) window.__waveScrollToSection(sec);
                        else sec.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            });
        });

        // Wheel event on OptionWheel container -> step through items
        let wheelTimeout = null;
        wheelNav.addEventListener('wheel', (e) => {
            e.preventDefault();
            const step = e.deltaY > 0 ? 1 : -1;
            const newT = Math.max(0, Math.min(n - 1, Math.round(target) + step));
            setWheelTarget(newT);

            if (wheelTimeout) clearTimeout(wheelTimeout);
            wheelTimeout = setTimeout(() => {
                const targetItem = wheelItems[newT];
                if (targetItem) {
                    const href = targetItem.getAttribute('href');
                    if (href === '#gallery') {
                        wheelNav.classList.add('nav-transparent');
                    } else {
                        wheelNav.classList.remove('nav-transparent');
                    }
                    const sec = document.querySelector(href);
                    if (sec) {
                        if (window.__waveScrollToSection) window.__waveScrollToSection(sec);
                        else sec.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            }, 100);
        }, { passive: false });

        // Observer for sections -> updates OptionWheel target smoothly
        const sectionObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const id = entry.target.getAttribute('id');
                    const matchingItem = wheelNav.querySelector(`.ow-item[href="#${id}"]`);
                    if (matchingItem) {
                        const index = parseInt(matchingItem.getAttribute('data-index'), 10);
                        if (!isNaN(index)) {
                            setWheelTarget(index);
                        }
                    }

                    // Side nav transparency on gallery section
                    if (id === 'gallery') {
                        wheelNav.classList.add('nav-transparent');
                    } else {
                        wheelNav.classList.remove('nav-transparent');
                    }

                    // Hide DAW button on footer
                    const headerDawBtn = document.getElementById('header-daw-btn');
                    if (headerDawBtn) {
                        if (id === 'footer') {
                            headerDawBtn.style.opacity = '0';
                            headerDawBtn.style.pointerEvents = 'none';
                        } else {
                            headerDawBtn.style.opacity = '1';
                            headerDawBtn.style.pointerEvents = 'auto';
                        }
                    }
                }
            });
        }, { threshold: 0.5 });

        sections.forEach(section => {
            sectionObserver.observe(section);
        });
    }

    // 3. РћРіСЂР°РЅРёС‡РµРЅРёРµ РґР°С‚С‹ (РЅРµР»СЊР·СЏ РІС‹Р±СЂР°С‚СЊ СЃРµРіРѕРґРЅСЏ Рё СЂР°РЅСЊС€Рµ)

    // 4. РњРѕРґР°Р»СЊРЅС‹Рµ РѕРєРЅР° (РРЅС„Рѕ)
    const authModal = document.getElementById('auth-modal');
    const infoModal = document.getElementById('info-modal');
    const bookingModal = document.getElementById('booking-modal');
    
    const infoData = {
        socials: {
            title: 'Наши соцсети',
            body: 'Подписывайтесь на нас, чтобы не пропустить обновления и новые сэмплы:<br><div class="social-links"><a href="https://t.me/wavemusic_support" target="_blank" rel="noopener noreferrer">Telegram</a><span style="opacity:0.6; font-size:0.88rem;">ВКонтакте и YouTube — скоро</span></div>'
        },
        support: {
            title: 'Поддержка 24/7',
            body: 'Если у вас возникли проблемы или вопросы по бронированию, мы всегда на связи.<br><br>Телефон: +7 (999) 228-52-67<br>Email: booking@waveprodmusic.com<br>Telegram: <a href="https://t.me/wavemusic_support" target="_blank" rel="noopener noreferrer" style="color:#c77dff; text-decoration:none; font-weight:600;">@wavemusic_support</a>'
        }
    };

    // РћС‚РєСЂС‹С‚РёРµ РјРѕРґР°Р»РѕРє РёР· РјРµРЅСЋ/РєРЅРѕРїРѕРє
    document.querySelectorAll('[data-open-modal]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const modalId = link.getAttribute('data-open-modal');
            
            if (modalId === 'auth') {
                authModal.classList.add('active');
                const tab = link.getAttribute('data-tab');
                if (tab) switchAuthTab(tab);
            } else if (modalId === 'info') {
                const infoKey = link.getAttribute('data-info');
                document.getElementById('info-title').innerHTML = infoData[infoKey].title;
                document.getElementById('info-body').innerHTML = infoData[infoKey].body;
                infoModal.classList.add('active');
            } else if (modalId === 'booking') {
                bookingModal.classList.add('active');
                document.getElementById('booking-form').style.display = 'flex';
                document.getElementById('booking-success').style.display = 'none';
            }
            
            closeMobileMenu();
        });
    });

    // Р—Р°РєСЂС‹С‚РёРµ РјРѕРґР°Р»РѕРє
    function closeModals() {
        if(authModal) authModal.classList.remove('active');
        if(infoModal) infoModal.classList.remove('active');
        if(bookingModal) bookingModal.classList.remove('active');
        resetForms();
    }

    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', closeModals);
    });

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModals();
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && document.querySelector('.modal-overlay.active')) {
            closeModals();
        }
    });

    // РџРµСЂРµРєР»СЋС‡РµРЅРёРµ РІРєР»Р°РґРѕРє Р’С…РѕРґ/Р РµРіРёСЃС‚СЂР°С†РёСЏ
    const tabBtns = document.querySelectorAll('.tab-btn');
    const authForms = document.querySelectorAll('.auth-form');

    function switchAuthTab(tabId) {
        tabBtns.forEach(btn => {
            if (btn.getAttribute('data-tab') === tabId) btn.classList.add('active');
            else btn.classList.remove('active');
        });
        authForms.forEach(form => {
            if (form.id === `${tabId}-form`) form.classList.add('active');
            else form.classList.remove('active');
        });
        resetForms();
    }

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            switchAuthTab(btn.getAttribute('data-tab'));
        });
    });

    // РЈС‚РёР»РёС‚С‹ РґР»СЏ РІР°Р»РёРґР°С†РёРё
    function resetForms() {
        document.querySelectorAll('.auth-form').forEach(f => {
            f.reset();
            const btn = f.querySelector('button');
            if(f.id === 'login-form') btn.textContent = 'Войти';
            if(f.id === 'register-form') btn.textContent = 'Зарегистрироваться';
            btn.style.backgroundColor = '';
            btn.style.borderColor = '';
        });
        document.querySelectorAll('.form-group input').forEach(input => {
            input.classList.remove('invalid');
            input.nextElementSibling.textContent = ''; 
        });
    }

    function showError(input, message) {
        input.classList.add('invalid');
        input.nextElementSibling.textContent = message;
    }

    function clearError(input) {
        input.classList.remove('invalid');
        input.nextElementSibling.textContent = '';
    }
 const phoneInput = document.getElementById('book-phone');
    if (phoneInput) {
        phoneInput.addEventListener('input', function (e) {
            let input = e.target.value.replace(/\D/g, ''); // РћСЃС‚Р°РІР»СЏРµРј С‚РѕР»СЊРєРѕ С†РёС„СЂС‹
            let formatted = '';
            
            if (input.length > 0) {
                if (input[0] === '8' || input[0] === '7' || input[0] === '9') {
                    if (input[0] === '9') input = '7' + input;
                    else input = '7' + input.substring(1);
                }
            }

            if (input.length === 0) {
                formatted = '';
            } else if (input.length <= 1) {
                formatted = '+7';
            } else if (input.length <= 4) {
                formatted = '+7 (' + input.substring(1);
            } else if (input.length <= 7) {
                formatted = '+7 (' + input.substring(1, 4) + ') ' + input.substring(4);
            } else if (input.length <= 9) {
                formatted = '+7 (' + input.substring(1, 4) + ') ' + input.substring(4, 7) + '-' + input.substring(7);
            } else {
                formatted = '+7 (' + input.substring(1, 4) + ') ' + input.substring(4, 7) + '-' + input.substring(7, 9) + '-' + input.substring(9, 11);
            }
            
            e.target.value = formatted;
        });
        
        phoneInput.addEventListener('keydown', function(e) {
            if (e.key === 'Backspace' && e.target.value.length <= 4) {
                e.target.value = '';
            }
        });

        phoneInput.addEventListener('blur', function(e) {
            if (e.target.value === '+7' || e.target.value === '+7 (') {
                e.target.value = '';
            }
        });
    }
    // Р’Р°Р»РёРґР°С†РёСЏ Р РµРіРёСЃС‚СЂР°С†РёРё
    const regForm = document.getElementById('register-form');
    if (regForm) {
        regForm.addEventListener('submit', (e) => {
            e.preventDefault();
            let isValid = true;
            
            const name = document.getElementById('reg-name');
            const email = document.getElementById('reg-email');
            const pass = document.getElementById('reg-password');
            const passConf = document.getElementById('reg-password-confirm');
            
            // РРјСЏ
            if (name.value.trim().length < 2) {
                showError(name, 'Имя слишком короткое (минимум 2 символа)');
                isValid = false;
            } else clearError(name);
            
            // Email (Regex РїСЂРѕРІРµСЂРєР°)
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email.value.trim())) {
                showError(email, 'Неверный формат email');
                isValid = false;
            } else clearError(email);
            

            
            // РџР°СЂРѕР»СЊ
            if (pass.value.length < 6) {
                showError(pass, 'Пароль должен быть от 6 символов');
                isValid = false;
            } else clearError(pass);
            
            // РџРѕРґС‚РІРµСЂР¶РґРµРЅРёРµ РїР°СЂРѕР»СЏ
            if (pass.value !== passConf.value || passConf.value === '') {
                showError(passConf, 'Пароли не совпадают');
                isValid = false;
            } else clearError(passConf);
            
            // Р•СЃР»Рё РІСЃРµ РІРµСЂРЅРѕ
            if (isValid) {
                const btn = regForm.querySelector('button');
                btn.textContent = 'Успешно!';
                btn.style.backgroundColor = '#4caf50';
                btn.style.borderColor = '#4caf50';
                
                setTimeout(() => {
                    closeModals();
                }, 1500);
            }
        });
    }

    // Р’Р°Р»РёРґР°С†РёСЏ Р’С…РѕРґР°
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            let isValid = true;
            
            const email = document.getElementById('login-email');
            const pass = document.getElementById('login-password');
            
            if (!email.value.trim()) {
                showError(email, 'Введите email');
                isValid = false;
            } else clearError(email);
            
            if (!pass.value) {
                showError(pass, 'Введите пароль');
                isValid = false;
            } else clearError(pass);
            
            if (isValid) {
                const btn = loginForm.querySelector('button');
                btn.textContent = 'Вход выполнен...';
                btn.style.backgroundColor = '#9d4edd';
                
                setTimeout(() => {
                    closeModals();
                }, 1000);
            }
        });
    }

    // Р’Р°Р»РёРґР°С†РёСЏ Р±СЂРѕРЅРёСЂРѕРІР°РЅРёСЏ Рё РѕС‚РїСЂР°РІРєР° РЅР° Р±РµРєРµРЅРґ
    // Online booking is handled by booking.js.

    document.querySelectorAll('.modal-close-btn').forEach(btn => {
        btn.addEventListener('click', closeModals);
    });

    // 5. РџР»Р°РІРЅС‹Р№ СЃРєСЂРѕР»Р» РїРѕ СЏРєРѕСЂРЅС‹Рј СЃСЃС‹Р»РєР°Рј ("РџСЂР°Р№СЃ" -> #services)
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const targetId = this.getAttribute('href');
            if (targetId === '#') return;

            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                if (window.__waveScrollToSection) {
                    window.__waveScrollToSection(targetElement);
                } else {
                    const main = document.querySelector('.scroll-container');
                    main.scrollTo({
                        top: targetElement.offsetTop,
                        behavior: 'smooth'
                    });
                }
            }
            
            closeMobileMenu();
        });
    });
});


    
// Р—Р°РіР»СѓС€РєР° РґР»СЏ Р·Р°РєСЂС‹С‚РёСЏ РјРѕР±РёР»СЊРЅРѕРіРѕ РјРµРЅСЋ, РµСЃР»Рё РјРµРЅСЋ РѕС‚СЃСѓС‚СЃС‚РІСѓРµС‚
function closeMobileMenu() {
    const nav = document.querySelector('.side-nav') || document.querySelector('.nav-links');
    if (nav && nav.classList.contains('open')) {
        nav.classList.remove('open');
    }
}


/* ===================================================
   РРќРўР•Р РђРљРўРР’РќР«Р™ A/B РђРЈР”РРћРџР›Р•Р•Р  РЎР РђР’РќР•РќРРЇ "Р”Рћ / РџРћРЎР›Р•"
   =================================================== */
/* ===================================================
   ИНТЕРАКТИВНЫЙ A/B АУДИОПЛЕЕР СРАВНЕНИЯ "ДО / ПОСЛЕ"
   =================================================== */
document.addEventListener('DOMContentLoaded', () => {
    const audioRaw = document.getElementById('ab-audio-raw');
    const audioMaster = document.getElementById('ab-audio-mastered');
    const playBtn = document.getElementById('ab-play-btn');
    const playIcon = document.getElementById('ab-play-icon');
    const pauseIcon = document.getElementById('ab-pause-icon');
    const btnRaw = document.getElementById('ab-btn-raw');
    const btnMaster = document.getElementById('ab-btn-mastered');
    const playerCard = document.querySelector('.ab-player-card');
    const discIcon = document.querySelector('.ab-disc-icon');
    const progressFill = document.getElementById('ab-progress-fill');
    const progressHandle = document.getElementById('ab-progress-handle');
    const scrubSurface = document.getElementById('ab-waveform-wrap');
    const currentTimeEl = document.getElementById('ab-current-time');
    const durationTimeEl = document.getElementById('ab-duration-time');
    const volumeSlider = document.getElementById('ab-volume-slider');
    const stateBadgeText = document.getElementById('ab-state-text');
    const specRaw = document.getElementById('spec-card-raw');
    const specMaster = document.getElementById('spec-card-mastered');
    const canvas = document.getElementById('ab-wave-canvas');

    if (!audioRaw || !audioMaster || !playBtn) return;

    const TRACK_DURATION = 38.6; // Точная длительность трека
    let isPlaying = false;
    let currentMode = 'mastered'; // 'raw' или 'mastered'
    let masterVolume = 0.85;
    let scrubbingPointer = null;
    const pendingSeeks = new Map();
    let refreshWaveform = () => {};

    function trackDuration() {
        const durations = [audioRaw.duration, audioMaster.duration].filter(d => Number.isFinite(d) && d > 0);
        return durations.length ? Math.min(...durations) : TRACK_DURATION;
    }

    function renderPosition(time) {
        const duration = trackDuration();
        const progress = Math.min(100, Math.max(0, time / duration * 100));
        progressFill.style.width = progress + '%';
        progressHandle.style.left = progress + '%';
        currentTimeEl.textContent = formatTime(time);
        durationTimeEl.textContent = formatTime(duration);
        scrubSurface.setAttribute('aria-valuemax', duration.toFixed(2));
        scrubSurface.setAttribute('aria-valuenow', time.toFixed(2));
        scrubSurface.setAttribute('aria-valuetext', formatTime(time) + ' из ' + formatTime(duration));
    }

    function seekTo(time) {
        const target = Math.max(0, Math.min(trackDuration() - 0.05, time));
        for (const audio of [audioMaster, audioRaw]) {
            if (audio.readyState === 0) {
                // Remember a seek made before the lazy-loaded WAV metadata arrives.
                const loading = pendingSeeks.has(audio);
                pendingSeeks.set(audio, target);
                // play() already starts loading; load() here would abort it.
                if (!loading && audio.paused) audio.load();
            } else {
                pendingSeeks.delete(audio);
                audio.currentTime = target;
            }
        }
        renderPosition(target);
        refreshWaveform();
    }

    for (const audio of [audioMaster, audioRaw]) {
        audio.addEventListener('loadedmetadata', () => {
            if (pendingSeeks.has(audio)) {
                audio.currentTime = Math.min(audio.duration - 0.05, pendingSeeks.get(audio));
                pendingSeeks.delete(audio);
            }
        });
    }

    // Web Audio API для живой синхронизации спектра с визуализатором волны
    let audioCtx = null;
    let analyser = null;
    let dataArray = null;

    function initVisualizerAudio() {
        if (audioCtx) return;
        try {
            const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
            audioCtx = new AudioCtxClass();
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 128; // 64 частотные полосы
            analyser.smoothingTimeConstant = 0.8;
            dataArray = new Uint8Array(analyser.frequencyBinCount);

            const sourceMaster = audioCtx.createMediaElementSource(audioMaster);
            const sourceRaw = audioCtx.createMediaElementSource(audioRaw);

            sourceMaster.connect(analyser);
            sourceRaw.connect(analyser);
            analyser.connect(audioCtx.destination);
        } catch (e) {
            console.warn('Web Audio API audio visualizer init note:', e);
        }
    }

    if (durationTimeEl) durationTimeEl.textContent = '0:38';

    function updateAudios() {
        if (currentMode === 'mastered') {
            audioMaster.volume = masterVolume;
            audioRaw.volume = 0; // заглушен, но идет синхронно
        } else {
            audioRaw.volume = masterVolume;
            audioMaster.volume = 0; // заглушен, но идет синхронно
        }
    }
    updateAudios();

    function formatTime(sec) {
        if (isNaN(sec) || sec < 0 || !isFinite(sec)) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    async function togglePlay() {
        initVisualizerAudio();
        if (audioCtx && audioCtx.state === 'suspended') {
            await audioCtx.resume();
        }

        const activeAudio = currentMode === 'mastered' ? audioMaster : audioRaw;
        const inactiveAudio = currentMode === 'mastered' ? audioRaw : audioMaster;

        if (!isPlaying) {
            try {
                // Ставим на паузу плеер отзывов и плеер портфолио, чтобы треки не играли одновременно
                const m1kOther = document.getElementById('m1k-global-audio');
                if (m1kOther && !m1kOther.paused) m1kOther.pause();
                if (window.__wavePauseWorks) window.__wavePauseWorks();

                if (activeAudio.ended) seekTo(0);
                if (!pendingSeeks.size && !activeAudio.seeking && !inactiveAudio.seeking) {
                    inactiveAudio.currentTime = activeAudio.currentTime;
                }
                audioMaster.playbackRate = 1.0;
                audioRaw.playbackRate = 1.0;
                updateAudios();

                await Promise.all([audioMaster.play(), audioRaw.play()]);
                isPlaying = true;
                playIcon.style.display = 'none';
                pauseIcon.style.display = 'block';
                discIcon.classList.add('playing');
            } catch (err) {
                audioMaster.pause();
                audioRaw.pause();
                isPlaying = false;
                playIcon.style.display = 'block';
                pauseIcon.style.display = 'none';
                discIcon.classList.remove('playing');
                console.error('Audio playback error:', err);
            }
        } else {
            pauseShowcase();
        }
    }

    function pauseShowcase() {
        if (!isPlaying && audioMaster.paused && audioRaw.paused) return;
        audioMaster.pause();
        audioRaw.pause();
        isPlaying = false;
        playIcon.style.display = 'block';
        pauseIcon.style.display = 'none';
        discIcon.classList.remove('playing');
    }
    window.__wavePauseShowcase = pauseShowcase;

    playBtn.addEventListener('click', togglePlay);

    function setMode(mode) {
        if (currentMode === mode) return;
        const oldActive = currentMode === 'mastered' ? audioMaster : audioRaw;
        currentMode = mode;
        const newActive = currentMode === 'mastered' ? audioMaster : audioRaw;

        // Синхронизируем позицию нового активного трека
        if (!pendingSeeks.size && !oldActive.seeking && !newActive.seeking) {
            newActive.currentTime = oldActive.currentTime;
        }
        newActive.playbackRate = 1.0;

        if (mode === 'raw') {
            btnRaw.classList.add('active');
            btnMaster.classList.remove('active');
            playerCard.classList.add('is-raw');
            playerCard.classList.remove('is-mastered');
            specRaw.classList.add('active');
            specMaster.classList.remove('active');
            stateBadgeText.textContent = 'RAW AUDIO • DEMO (-6dB)';
            stateBadgeText.parentElement.style.borderColor = 'rgba(255, 77, 77, 0.5)';
            stateBadgeText.parentElement.style.background = 'rgba(255, 77, 77, 0.12)';
            stateBadgeText.parentElement.style.color = '#ff6b6b';
        } else {
            btnMaster.classList.add('active');
            btnRaw.classList.remove('active');
            playerCard.classList.add('is-mastered');
            playerCard.classList.remove('is-raw');
            specMaster.classList.add('active');
            specRaw.classList.remove('active');
            stateBadgeText.textContent = 'MASTERED • 3D STEREO';
            stateBadgeText.parentElement.style.borderColor = 'rgba(157, 78, 221, 0.4)';
            stateBadgeText.parentElement.style.background = 'rgba(157, 78, 221, 0.15)';
            stateBadgeText.parentElement.style.color = '#c77dff';
        }

        updateAudios();
    }

    btnRaw.addEventListener('click', () => setMode('raw'));
    btnMaster.addEventListener('click', () => setMode('mastered'));

    volumeSlider.addEventListener('input', (e) => {
        masterVolume = parseFloat(e.target.value);
        volumeSlider.setAttribute('aria-valuetext', Math.round(masterVolume * 100) + '%');
        updateAudios();
    });

    // Обработчик тика: активный трек играет плавно, без смены playbackRate и без заиканий
    function onAudioTick(sourceAudio) {
        const activeAudio = currentMode === 'mastered' ? audioMaster : audioRaw;
        const inactiveAudio = currentMode === 'mastered' ? audioRaw : audioMaster;
        if (sourceAudio !== activeAudio || scrubbingPointer !== null || pendingSeeks.size ||
            activeAudio.seeking || inactiveAudio.seeking) return;

        const curTime = activeAudio.currentTime;

        renderPosition(curTime);

        // Корректируем ТОЛЬКО неактивный трек, если он отстал, активный не трогаем!
        const drift = activeAudio.currentTime - inactiveAudio.currentTime;
        if (Math.abs(drift) > 0.18) {
            inactiveAudio.currentTime = activeAudio.currentTime;
        }
    }

    audioMaster.addEventListener('timeupdate', () => onAudioTick(audioMaster));
    audioRaw.addEventListener('timeupdate', () => onAudioTick(audioRaw));

    function onEnded(sourceAudio) {
        const activeAudio = currentMode === 'mastered' ? audioMaster : audioRaw;
        if (sourceAudio !== activeAudio || scrubbingPointer !== null || activeAudio.seeking) return;
        seekTo(0);
        if (isPlaying) {
            audioMaster.play();
            audioRaw.play();
        }
    }
    audioMaster.addEventListener('ended', () => onEnded(audioMaster));
    audioRaw.addEventListener('ended', () => onEnded(audioRaw));

    function scrub(e) {
        const rect = scrubSurface.getBoundingClientRect();
        if (!rect.width) return;
        const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
        const pct = clickX / rect.width;
        seekTo(pct * trackDuration());
    }

    scrubSurface.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        scrubbingPointer = e.pointerId;
        scrubSurface.setPointerCapture(e.pointerId);
        scrubSurface.focus({ preventScroll: true });
        scrubSurface.classList.add('is-scrubbing');
        scrub(e);
    });
    scrubSurface.addEventListener('pointermove', e => {
        if (e.pointerId === scrubbingPointer) scrub(e);
    });
    function finishScrub(e) {
        if (e.pointerId !== scrubbingPointer) return;
        if (e.type === 'pointerup') scrub(e);
        scrubbingPointer = null;
        scrubSurface.classList.remove('is-scrubbing');
        if (scrubSurface.hasPointerCapture(e.pointerId)) scrubSurface.releasePointerCapture(e.pointerId);
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        scrubSurface.addEventListener(event, finishScrub);
    }
    scrubSurface.addEventListener('keydown', e => {
        const activeAudio = currentMode === 'mastered' ? audioMaster : audioRaw;
        const time = pendingSeeks.get(activeAudio) ?? activeAudio.currentTime;
        const targets = { ArrowLeft: time - 2, ArrowDown: time - 2,
            ArrowRight: time + 2, ArrowUp: time + 2, Home: 0, End: trackDuration() };
        if (!(e.key in targets)) return;
        e.preventDefault();
        seekTo(targets[e.key]);
    });

    // ==========================================
    // ЖИВОЙ НЕОНОВЫЙ ВИЗУАЛИЗАТОР СПЕКТРА
    // ==========================================
    if (canvas) {
        const ctx = canvas.getContext('2d');

        function resizeCanvas() {
            canvas.width = canvas.parentElement.clientWidth * Math.min(2, window.devicePixelRatio || 1);
            canvas.height = canvas.parentElement.clientHeight * Math.min(2, window.devicePixelRatio || 1);
        }
        resizeCanvas();
        window.addEventListener('resize', () => { resizeCanvas(); refreshWaveform(); });

        // Статический профиль формы волны трека
        const numBars = 64;
        const barHeights = [];
        for (let i = 0; i < numBars; i++) {
            const centerDist = Math.abs(i - numBars / 2) / (numBars / 2);
            const base = (1 - Math.pow(centerDist, 1.35)) * 0.72 + 0.18;
            const variation = (Math.sin(i * 0.45) * 0.18 + Math.cos(i * 0.85) * 0.12);
            barHeights.push(Math.max(0.14, Math.min(0.95, base + variation)));
        }

        let waveformFrame = null;
        let waveformVisible = false;
        refreshWaveform = function () {
            if (waveformFrame !== null) cancelAnimationFrame(waveformFrame);
            waveformFrame = null;
            if (waveformVisible && !document.hidden) drawWaveform();
        };
        function drawWaveform() {
            waveformFrame = null;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const w = canvas.width;
            const h = canvas.height;
            const barWidth = (w / numBars) * 0.65;
            const gap = (w / numBars) * 0.35;
            const activeAudio = currentMode === 'mastered' ? audioMaster : audioRaw;
            const progress = Math.min(1, (pendingSeeks.get(activeAudio) ?? activeAudio.currentTime) / trackDuration());

            // Получаем спектр частот из Web Audio API
            let hasRealData = false;
            if (analyser && isPlaying && dataArray) {
                analyser.getByteFrequencyData(dataArray);
                hasRealData = true;
            }

            for (let i = 0; i < numBars; i++) {
                const x = i * (barWidth + gap) + gap / 2;
                let barH = barHeights[i] * (h * 0.72);

                if (isPlaying) {
                    if (hasRealData) {
                        // Живая реакция на звук: бас (слева), вокал/мид (центр), хэты (справа)
                        const freqVal = dataArray[i] / 255.0;
                        const boost = currentMode === 'mastered' ? 1.35 : 0.95;
                        const reactiveH = (barHeights[i] * 0.35 + freqVal * 0.85) * (h * 0.82) * boost;
                        barH = Math.max(5, Math.min(h * 0.95, reactiveH));
                    } else {
                        // Плавная волна, если контекст еще не инициализирован
                        const waveBoost = currentMode === 'mastered' ? 1.3 : 0.7;
                        const pulse = Math.sin((Date.now() / 110) + i * 0.32) * (5 * waveBoost);
                        barH = Math.max(5, barHeights[i] * (h * 0.72) + pulse);
                    }
                }

                const y = (h - barH) / 2;
                const isPassed = (i / numBars) <= progress;

                if (isPassed) {
                    if (currentMode === 'mastered') {
                        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
                        grad.addColorStop(0, '#e0aaff');
                        grad.addColorStop(0.5, '#c77dff');
                        grad.addColorStop(1, '#7b2cbf');
                        ctx.fillStyle = grad;
                        ctx.shadowColor = '#c77dff';
                        ctx.shadowBlur = isPlaying ? 14 : 6;
                    } else {
                        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
                        grad.addColorStop(0, '#ff8787');
                        grad.addColorStop(1, '#e03131');
                        ctx.fillStyle = grad;
                        ctx.shadowColor = '#ff6b6b';
                        ctx.shadowBlur = isPlaying ? 10 : 4;
                    }
                } else {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
                    ctx.shadowBlur = 0;
                }

                ctx.beginPath();
                const radius = Math.min(barWidth / 2, 3);
                if (ctx.roundRect) {
                    ctx.roundRect(x, y, barWidth, barH, radius);
                } else {
                    ctx.rect(x, y, barWidth, barH);
                }
                ctx.fill();
            }

            if (isPlaying && waveformVisible && !document.hidden) {
                waveformFrame = requestAnimationFrame(drawWaveform);
            }
        }

        const waveformSection = document.getElementById('showcase');
        if ('IntersectionObserver' in window && waveformSection) {
            new IntersectionObserver(entries => {
                waveformVisible = entries[0].isIntersecting;
                refreshWaveform();
            }).observe(waveformSection);
        } else {
            waveformVisible = true;
            refreshWaveform();
        }
        document.addEventListener('visibilitychange', refreshWaveform);
        for (const audio of [audioRaw, audioMaster]) {
            for (const event of ['play', 'pause', 'timeupdate', 'seeking', 'seeked']) {
                audio.addEventListener(event, refreshWaveform);
            }
        }
        btnRaw.addEventListener('click', refreshWaveform);
        btnMaster.addEventListener('click', refreshWaveform);
        playBtn.addEventListener('click', () => requestAnimationFrame(refreshWaveform));
    }
});


/* ===================================================
   SWIPER 3D COVERFLOW: STUDIO GEAR SLIDER
   =================================================== */
document.addEventListener('DOMContentLoaded', () => {
    // РџСЂРѕРІРµСЂСЏРµРј РЅР°Р»РёС‡РёРµ Р±РёР±Р»РёРѕС‚РµРєРё Swiper Рё РєРѕРЅС‚РµР№РЅРµСЂР°
    if (typeof Swiper === 'undefined') {
        console.warn('Swiper library is not loaded.');
        return;
    }

    const gearSwiperEl = document.querySelector('.gear-swiper');
    if (!gearSwiperEl) return;

    // Клонируем оригинальные слайды для плавного бесконечного 3D Coverflow без дублирования в HTML
    const gearWrapper = gearSwiperEl.querySelector('.swiper-wrapper');
    if (gearWrapper && gearWrapper.children.length > 0 && gearWrapper.children.length <= 10) {
        const origGearSlides = Array.from(gearWrapper.children);
        origGearSlides.forEach(slide => gearWrapper.appendChild(slide.cloneNode(true)));
    }

    const gearSwiper = new Swiper('.gear-swiper', {
        // 3D Coverflow СЌС„С„РµРєС‚
        effect: 'coverflow',
        grabCursor: true,
        centeredSlides: true,
        slidesPerView: 'auto',
        initialSlide: 0,
        loop: true,
        loopAdditionalSlides: 2,
        loopPreventsSliding: true,
        watchSlidesProgress: true,
        slideToClickedSlide: true,
        speed: 650,
        
        // 3D РЅР°СЃС‚СЂРѕР№РєРё Coverflow: РіР»СѓР±РѕРєР°СЏ РїРµСЂСЃРїРµРєС‚РёРІР° Рё СЃРёРјРјРµС‚СЂРёС‡РЅС‹Р№ РІС‹С…РѕРґ Р·Р° РѕР±Р° РєСЂР°СЏ СЌРєСЂР°РЅР°
        coverflowEffect: {
            rotate: 22,          // РєРѕРјС„РѕСЂС‚РЅС‹Р№ СѓРіРѕР» РїРѕРІРѕСЂРѕС‚Р° Р±РѕРєРѕРІС‹С… РєР°СЂС‚РѕС‡РµРє
            stretch: 15,         // РїР»РѕС‚РЅРѕРµ РїРµСЂРµРєСЂС‹С‚РёРµ
            depth: 180,          // РіР»СѓР±РёРЅР° 3D
            modifier: 1,         // РјРЅРѕР¶РёС‚РµР»СЊ
            slideShadows: false, // РєР°СЃС‚РѕРјРЅС‹Рµ РЅРµРѕРЅРѕРІС‹Рµ С‚РµРЅРё
        },

        // РђРІС‚РѕРїСЂРѕРєСЂСѓС‚РєР°
        autoplay: {
            delay: 3200,
            disableOnInteraction: false,
            pauseOnMouseEnter: true, // РїР°СѓР·Р° РїСЂРё РЅР°РІРµРґРµРЅРёРё РјС‹С€Рё
        },

        // РќР°РІРёРіР°С†РёСЏ СЃС‚СЂРµР»РєР°РјРё
        navigation: {
            nextEl: '#gear-next-btn',
            prevEl: '#gear-prev-btn',
        },

        // РџР°РіРёРЅР°С†РёСЏ С‚РѕС‡РєР°РјРё
        pagination: {
            el: '.gear-pagination',
            clickable: true,
        },

        // РЈРїСЂР°РІР»РµРЅРёРµ РєР»Р°РІРёР°С‚СѓСЂРѕР№ (СЃС‚СЂРµР»РєРё РІР»РµРІРѕ/РІРїСЂР°РІРѕ)
        keyboard: {
            enabled: true,
            onlyInViewport: true,
        },

        // РЈРїСЂР°РІР»РµРЅРёРµ С‚Р°С‡РµРј Рё РјС‹С€СЊСЋ (РїР»Р°РІРЅРѕРµ РѕРіСЂР°РЅРёС‡РµРЅРёРµ РїРѕ РІСЂРµРјРµРЅРё)
        mousewheel: {
            forceToAxis: true,
            thresholdDelta: 40,
            thresholdTime: 400,
            sensitivity: 1,
        }
    });

    // Остановка автопрокрутки при наведении и вне видимости секции #gear
    const sliderWrap = document.querySelector('.gear-slider-container');
    const gearSection = document.getElementById('gear');
    let gearHovering = false;
    let gearVisible = false;
    const syncGearAutoplay = () => {
        if (!gearSwiper.autoplay) return;
        if (gearVisible && !gearHovering && !document.hidden) gearSwiper.autoplay.start();
        else gearSwiper.autoplay.stop();
    };
    if (sliderWrap) {
        sliderWrap.addEventListener('mouseenter', () => { gearHovering = true; syncGearAutoplay(); });
        sliderWrap.addEventListener('mouseleave', () => { gearHovering = false; syncGearAutoplay(); });
    }
    if (gearSection && 'IntersectionObserver' in window) {
        gearSwiper.autoplay?.stop();
        new IntersectionObserver(entries => {
            gearVisible = entries[0].isIntersecting;
            syncGearAutoplay();
        }, { threshold: 0.1 }).observe(gearSection);
        document.addEventListener('visibilitychange', syncGearAutoplay);
    }
});


/* ===================================================
   SWIPER 3D COVERFLOW: ARTISTS & REVIEWS SLIDER
   =================================================== */
document.addEventListener('DOMContentLoaded', () => {
    if (typeof Swiper === 'undefined') return;

    const reviewsSwiperEl = document.querySelector('.reviews-swiper');
    if (!reviewsSwiperEl) return;

    // Клонируем оригинальные отзывы (x3) для плавного бесконечного 3D Coverflow без копипасты в HTML
    const reviewsWrapper = reviewsSwiperEl.querySelector('.swiper-wrapper');
    if (reviewsWrapper && reviewsWrapper.children.length > 0 && reviewsWrapper.children.length <= 10) {
        const origReviewSlides = Array.from(reviewsWrapper.children);
        for (let copy = 0; copy < 2; copy++) {
            origReviewSlides.forEach(slide => reviewsWrapper.appendChild(slide.cloneNode(true)));
        }
    }

    const reviewsSwiper = new Swiper('.reviews-swiper', {
        effect: 'coverflow',
        grabCursor: true,
        centeredSlides: true,
        slidesPerView: 'auto',
        initialSlide: 0,
        loop: true,
        loopAdditionalSlides: 2,
        loopPreventsSliding: true,
        watchSlidesProgress: true,
        slideToClickedSlide: true,
        speed: 650,

        // 3D РЅР°СЃС‚СЂРѕР№РєРё СЃ РєСЂР°СЃРёРІС‹Рј Р±РёСЂСЋР·РѕРІРѕ-РЅРµРѕРЅРѕРІС‹Рј РІР°Р№Р±РѕРј
        coverflowEffect: {
            rotate: 20,
            stretch: 10,
            depth: 170,
            modifier: 1,
            slideShadows: false,
        },

        // РђРІС‚РѕРїСЂРѕРєСЂСѓС‚РєР°
        autoplay: {
            delay: 3600,
            disableOnInteraction: false,
            pauseOnMouseEnter: true,
        },

        // РќР°РІРёРіР°С†РёСЏ
        navigation: {
            nextEl: '#reviews-next-btn',
            prevEl: '#reviews-prev-btn',
        },

        // РџР°РіРёРЅР°С†РёСЏ
        pagination: {
            el: '.reviews-pagination',
            clickable: true,
        },

        keyboard: {
            enabled: true,
            onlyInViewport: true,
        },

        mousewheel: {
            forceToAxis: true,
            thresholdDelta: 40,
            thresholdTime: 400,
            sensitivity: 1,
        }
    });

    // Остановка автопрокрутки при наведении и вне видимости секции #reviews
    const reviewsContainer = document.querySelector('.reviews-slider-container');
    const reviewsSection = document.getElementById('reviews');
    let reviewsHovering = false;
    let reviewsVisible = false;
    const syncReviewsAutoplay = () => {
        if (!reviewsSwiper.autoplay) return;
        if (reviewsVisible && !reviewsHovering && !document.hidden) reviewsSwiper.autoplay.start();
        else reviewsSwiper.autoplay.stop();
    };
    if (reviewsContainer) {
        reviewsContainer.addEventListener('mouseenter', () => { reviewsHovering = true; syncReviewsAutoplay(); });
        reviewsContainer.addEventListener('mouseleave', () => { reviewsHovering = false; syncReviewsAutoplay(); });
    }
    if (reviewsSection && 'IntersectionObserver' in window) {
        reviewsSwiper.autoplay?.stop();
        new IntersectionObserver(entries => {
            reviewsVisible = entries[0].isIntersecting;
            syncReviewsAutoplay();
        }, { threshold: 0.1 }).observe(reviewsSection);
        document.addEventListener('visibilitychange', syncReviewsAutoplay);
    }

    // ==========================================
    // Плеер для карточек отзывов (M1klussshevskiy, Yaroslave и др.)
    // ==========================================
    const m1kAudio = document.getElementById('m1k-global-audio');
    const toastEl = document.getElementById('m1k-toast');
    let toastTimeout = null;
    let currentReviewAudioSrc = m1kAudio ? (m1kAudio.getAttribute('src') || 'audio/m1klussshevskiy_ttg.mp3') : 'audio/m1klussshevskiy_ttg.mp3';

    function showM1kToast(msg) {
        if (!toastEl) return;
        if (msg) {
            const msgSpan = toastEl.querySelector('.m1k-toast-msg');
            if (msgSpan) msgSpan.textContent = msg;
        }
        toastEl.classList.add('show');
        if (toastTimeout) clearTimeout(toastTimeout);
        toastTimeout = setTimeout(() => {
            toastEl.classList.remove('show');
        }, 3800);
    }

    function updateReviewAudioState(isPlaying) {
        const btns = document.querySelectorAll('.review-audio-btn, .m1k-play-btn');
        btns.forEach(btn => {
            const src = btn.dataset.audioSrc || 'audio/m1klussshevskiy_ttg.mp3';
            const title = btn.dataset.audioTitle || 'M1klussshevskiy - ТТГ';
            const active = isPlaying && src === currentReviewAudioSrc;
            const playIcon = btn.querySelector('.m1k-play-icon');
            const pauseIcon = btn.querySelector('.m1k-pause-icon');
            btn.classList.toggle('is-playing', active);
            btn.setAttribute('title', `${active ? 'Пауза' : 'Слушать'}: ${title}`);
            if (playIcon) playIcon.style.display = active ? 'none' : 'block';
            if (pauseIcon) pauseIcon.style.display = active ? 'block' : 'none';
        });
    }

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.review-audio-btn, .m1k-play-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();

        if (!m1kAudio) {
            showM1kToast('Аудиоплеер не инициализирован');
            return;
        }

        const targetSrc = btn.dataset.audioSrc || 'audio/m1klussshevskiy_ttg.mp3';
        const isSameTrack = currentReviewAudioSrc === targetSrc;

        if (!isSameTrack) {
            m1kAudio.pause();
            currentReviewAudioSrc = targetSrc;
            m1kAudio.setAttribute('src', targetSrc);
        }

        if (m1kAudio.paused || !isSameTrack) {
            // Ставим на паузу A/B-стенд и плеер портфолио, чтобы треки не накладывались
            if (window.__wavePauseShowcase) window.__wavePauseShowcase();
            if (window.__wavePauseWorks) window.__wavePauseWorks();
            const playPromise = m1kAudio.play();
            if (playPromise !== undefined) {
                playPromise
                    .then(() => {
                        updateReviewAudioState(true);
                    })
                    .catch(err => {
                        console.warn('Playback error or file missing:', err);
                        updateReviewAudioState(false);
                        showM1kToast('Не удалось воспроизвести трек: ' + targetSrc);
                    });
            }
        } else {
            m1kAudio.pause();
            updateReviewAudioState(false);
        }
    });

    if (m1kAudio) {
        m1kAudio.addEventListener('play', () => updateReviewAudioState(true));
        m1kAudio.addEventListener('pause', () => updateReviewAudioState(false));
        m1kAudio.addEventListener('ended', () => updateReviewAudioState(false));
        m1kAudio.addEventListener('error', () => {
            updateReviewAudioState(false);
        });
    }
});


/* ===================================================
   INFINITE 3D GRID MENU (WEBGL2) GALLERY
   =================================================== */
const GALLERY_ITEMS = [
    { image: "images/gallery/studio_entrance.jpg", badge: "STUDIO ENTRANCE • 24/7", title: "Вход в студию", description: "Стильная входная группа с неоновой вывеской и уютной зоной ожидания в историческом центре." },
    { image: "images/gallery/studio_awards.jpg", badge: "AWARDS & CERTIFICATES", title: "Стена наград", description: "Наши золотые и платиновые сертификаты за релизы, собравшие миллионы прослушиваний." },
    { image: "images/gallery/studio_mixing_session.jpg", badge: "ANALOG MIXING • DSP", title: "Процесс сведения", description: "Работа с миксом на аналоговой консоли с применением топового железа от SSL и Neve." },
    { image: "images/gallery/studio_artist_m1klussshevskiy.jpg", badge: "VOCAL RECORDING • ARTIST", title: "M1klussshevskiy", description: "Популярный исполнитель M1klussshevskiy на записи нового сингла в профессиональной изолированной вокальной кабине." },
    { image: "images/gallery/studio_vip_suite.jpg", badge: "VIP LOUNGE & SUITE", title: "VIP Студийный Сьют", description: "Атмосферный зал с фирменным неоновым логотипом Wave, кожаными диванами и премиальным сетапом." },
    { image: "images/gallery/studio_main.jpg", badge: "CONTROL ROOM • 5.1 AUDIO", title: "Главная аппаратная", description: "Флагманская аппаратная с мониторами Genelec, аналоговым сумматором и идеальной акустикой." }
];

// 12-vertex icosahedron antipodal pairs:
// Pairs: (6, 5) -> 0, (7, 4) -> 1, (8, 11) -> 2, (9, 10) -> 3, (0, 3) -> 4, (1, 2) -> 5
const VERTEX_TO_ITEM = [
    4, // Vertex 0 -> Item 4 (VIP Студийный Сьют)
    5, // Vertex 1 -> Item 5 (Главная аппаратная)
    5, // Vertex 2 -> Item 5 (Зеркально противоположная Vertex 1)
    4, // Vertex 3 -> Item 4 (Зеркально противоположная Vertex 0)
    1, // Vertex 4 -> Item 1 (Зеркально противоположная Vertex 7)
    0, // Vertex 5 -> Item 0 (Зеркально противоположная Vertex 6)
    0, // Vertex 6 -> Item 0 (Вход в студию - стартовая точка)
    1, // Vertex 7 -> Item 1 (Стена наград)
    2, // Vertex 8 -> Item 2 (Процесс сведения)
    3, // Vertex 9 -> Item 3 (M1klussshevskiy)
    3, // Vertex 10 -> Item 3 (Зеркально противоположная Vertex 9)
    2  // Vertex 11 -> Item 2 (Зеркально противоположная Vertex 8)
];

const discVertShaderSource = `#version 300 es

uniform mat4 uWorldMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjectionMatrix;
uniform vec3 uCameraPosition;
uniform vec4 uRotationAxisVelocity;

in vec3 aModelPosition;
in vec3 aModelNormal;
in vec2 aModelUvs;
in mat4 aInstanceMatrix;

out vec2 vUvs;
out float vAlpha;
flat out int vInstanceId;

#define PI 3.141593

void main() {
    vec4 worldPosition = uWorldMatrix * aInstanceMatrix * vec4(aModelPosition, 1.);

    vec3 centerPos = (uWorldMatrix * aInstanceMatrix * vec4(0., 0., 0., 1.)).xyz;
    float radius = length(centerPos.xyz);

    if (gl_VertexID > 0) {
        vec3 rotationAxis = uRotationAxisVelocity.xyz;
        float rotationVelocity = min(.15, uRotationAxisVelocity.w * 15.);
        if (rotationVelocity > 0.0001) {
            vec3 crossVec = cross(centerPos, rotationAxis);
            float crossLen = length(crossVec);
            if (crossLen > 0.0001) {
                vec3 stretchDir = crossVec / crossLen;
                vec3 relPos = worldPosition.xyz - centerPos;
                float relLen = length(relPos);
                if (relLen > 0.0001) {
                    vec3 relativeVertexPos = relPos / relLen;
                    float strength = dot(stretchDir, relativeVertexPos);
                    float invAbsStrength = min(0., abs(strength) - 1.);
                    strength = rotationVelocity * sign(strength) * abs(invAbsStrength * invAbsStrength * invAbsStrength + 1.);
                    worldPosition.xyz += stretchDir * strength;
                }
            }
        }
    }

    worldPosition.xyz = radius * normalize(worldPosition.xyz);

    gl_Position = uProjectionMatrix * uViewMatrix * worldPosition;

    vAlpha = smoothstep(0.2, 1., normalize(worldPosition.xyz).z) * .88 + .12;
    vUvs = aModelUvs;
    vInstanceId = gl_InstanceID;
}
`;

const discFragShaderSource = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform int uItemCount;
uniform int uAtlasSize;

out vec4 outColor;

in vec2 vUvs;
in float vAlpha;
flat in int vInstanceId;

// 12-vertex icosahedron antipodal pairs:
// Pairs: (6, 5) -> 0, (7, 4) -> 1, (8, 11) -> 2, (9, 10) -> 3, (0, 3) -> 4, (1, 2) -> 5
int getMappedItemIndex(int id, int itemCount) {
    if (id == 5 || id == 6) return 0 % itemCount;
    if (id == 4 || id == 7) return 1 % itemCount;
    if (id == 8 || id == 11) return 2 % itemCount;
    if (id == 9 || id == 10) return 3 % itemCount;
    if (id == 0 || id == 3) return 4 % itemCount;
    if (id == 1 || id == 2) return 5 % itemCount;
    return id % itemCount;
}

void main() {
    int itemIndex = getMappedItemIndex(vInstanceId, uItemCount);
    int cellsPerRow = uAtlasSize;
    int cellX = itemIndex % cellsPerRow;
    int cellY = itemIndex / cellsPerRow;
    vec2 cellSize = vec2(1.0) / vec2(float(cellsPerRow));
    vec2 cellOffset = vec2(float(cellX), float(cellY)) * cellSize;

    ivec2 texSize = textureSize(uTex, 0);
    float imageAspect = float(texSize.x) / float(texSize.y);
    float containerAspect = 1.0;
    
    float scale = max(imageAspect / containerAspect, 
                     containerAspect / imageAspect);
    
    vec2 st = vec2(vUvs.x, 1.0 - vUvs.y);
    st = (st - 0.5) * scale + 0.5;
    
    st = clamp(st, 0.0, 1.0);
    
    st = st * cellSize + cellOffset;
    
    outColor = texture(uTex, st);
    outColor.a *= vAlpha;
}
`;

class GalleryFace {
  constructor(a, b, c) {
    this.a = a;
    this.b = b;
    this.c = c;
  }
}

class GalleryVertex {
  constructor(x, y, z) {
    const { vec2, vec3 } = window.glMatrix || {};
    this.position = vec3.fromValues(x, y, z);
    this.normal = vec3.create();
    this.uv = vec2.create();
  }
}

class GalleryGeometry {
  constructor() {
    this.vertices = [];
    this.faces = [];
  }

  addVertex(...args) {
    for (let i = 0; i < args.length; i += 3) {
      this.vertices.push(new GalleryVertex(args[i], args[i + 1], args[i + 2]));
    }
    return this;
  }

  addFace(...args) {
    for (let i = 0; i < args.length; i += 3) {
      this.faces.push(new GalleryFace(args[i], args[i + 1], args[i + 2]));
    }
    return this;
  }

  get lastVertex() {
    return this.vertices[this.vertices.length - 1];
  }

  subdivide(divisions = 1) {
    const midPointCache = {};
    let f = this.faces;

    for (let div = 0; div < divisions; ++div) {
      const newFaces = new Array(f.length * 4);

      f.forEach((face, ndx) => {
        const mAB = this.getMidPoint(face.a, face.b, midPointCache);
        const mBC = this.getMidPoint(face.b, face.c, midPointCache);
        const mCA = this.getMidPoint(face.c, face.a, midPointCache);

        const i = ndx * 4;
        newFaces[i + 0] = new GalleryFace(face.a, mAB, mCA);
        newFaces[i + 1] = new GalleryFace(face.b, mBC, mAB);
        newFaces[i + 2] = new GalleryFace(face.c, mCA, mBC);
        newFaces[i + 3] = new GalleryFace(mAB, mBC, mCA);
      });

      f = newFaces;
    }

    this.faces = f;
    return this;
  }

  spherize(radius = 1) {
    const { vec3 } = window.glMatrix || {};
    this.vertices.forEach(vertex => {
      vec3.normalize(vertex.normal, vertex.position);
      vec3.scale(vertex.position, vertex.normal, radius);
    });
    return this;
  }

  get data() {
    return {
      vertices: this.vertexData,
      indices: this.indexData,
      normals: this.normalData,
      uvs: this.uvData
    };
  }

  get vertexData() {
    return new Float32Array(this.vertices.flatMap(v => Array.from(v.position)));
  }

  get normalData() {
    return new Float32Array(this.vertices.flatMap(v => Array.from(v.normal)));
  }

  get uvData() {
    return new Float32Array(this.vertices.flatMap(v => Array.from(v.uv)));
  }

  get indexData() {
    return new Uint16Array(this.faces.flatMap(f => [f.a, f.b, f.c]));
  }

  getMidPoint(ndxA, ndxB, cache) {
    const cacheKey = ndxA < ndxB ? `k_${ndxB}_${ndxA}` : `k_${ndxA}_${ndxB}`;
    if (Object.prototype.hasOwnProperty.call(cache, cacheKey)) {
      return cache[cacheKey];
    }
    const a = this.vertices[ndxA].position;
    const b = this.vertices[ndxB].position;
    const ndx = this.vertices.length;
    cache[cacheKey] = ndx;
    this.addVertex((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
    return ndx;
  }
}

class GalleryIcosahedronGeometry extends GalleryGeometry {
  constructor() {
    super();
    const t = Math.sqrt(5) * 0.5 + 0.5;
    this.addVertex(
      -1,  t,  0,   1,  t,  0,  -1, -t,  0,   1, -t,  0,
       0, -1,  t,   0,  1,  t,   0, -1, -t,   0,  1, -t,
       t,  0, -1,   t,  0,  1,  -t,  0, -1,  -t,  0,  1
    ).addFace(
      0, 11,  5,   0,  5,  1,   0,  1,  7,   0,  7, 10,   0, 10, 11,
      1,  5,  9,   5, 11,  4,  11, 10,  2,  10,  7,  6,   7,  1,  8,
      3,  9,  4,   3,  4,  2,   3,  2,  6,   3,  6,  8,   3,  8,  9,
      4,  9,  5,   2,  4, 11,   6,  2, 10,   8,  6,  7,   9,  8,  1
    );
  }
}

class GalleryDiscGeometry extends GalleryGeometry {
  constructor(steps = 4, radius = 1) {
    super();
    steps = Math.max(4, steps);

    const alpha = (2 * Math.PI) / steps;

    this.addVertex(0, 0, 0);
    this.lastVertex.uv[0] = 0.5;
    this.lastVertex.uv[1] = 0.5;

    for (let i = 0; i < steps; ++i) {
      const x = Math.cos(alpha * i);
      const y = Math.sin(alpha * i);
      this.addVertex(radius * x, radius * y, 0);
      this.lastVertex.uv[0] = x * 0.5 + 0.5;
      this.lastVertex.uv[1] = y * 0.5 + 0.5;

      if (i > 0) {
        this.addFace(0, i, i + 1);
      }
    }
    this.addFace(0, steps, 1);
  }
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  const success = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
  if (success) return shader;
  console.error(gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

function createProgram(gl, shaderSources, transformFeedbackVaryings, attribLocations) {
  const program = gl.createProgram();
  [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, ndx) => {
    const shader = createShader(gl, type, shaderSources[ndx]);
    if (shader) gl.attachShader(program, shader);
  });
  if (transformFeedbackVaryings) {
    gl.transformFeedbackVaryings(program, transformFeedbackVaryings, gl.SEPARATE_ATTRIBS);
  }
  if (attribLocations) {
    for (const attrib in attribLocations) {
      gl.bindAttribLocation(program, attribLocations[attrib], attrib);
    }
  }
  gl.linkProgram(program);
  const success = gl.getProgramParameter(program, gl.LINK_STATUS);
  if (success) return program;
  console.error(gl.getProgramInfoLog(program));
  gl.deleteProgram(program);
  return null;
}

function makeVertexArray(gl, bufLocNumElmPairs, indices) {
  const va = gl.createVertexArray();
  gl.bindVertexArray(va);
  for (const [buffer, loc, numElem] of bufLocNumElmPairs) {
    if (loc === -1) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, numElem, gl.FLOAT, false, 0, 0);
  }
  if (indices) {
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return va;
}

function resizeCanvasToDisplaySize(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const displayWidth = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const displayHeight = Math.max(1, Math.round(canvas.clientHeight * dpr));
  const needResize = canvas.width !== displayWidth || canvas.height !== displayHeight;
  if (needResize) {
    canvas.width = displayWidth;
    canvas.height = displayHeight;
  }
  return needResize;
}

function makeBuffer(gl, sizeOrData, usage) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, sizeOrData, usage);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return buf;
}

function createAndSetupTexture(gl, minFilter, magFilter, wrapS, wrapT) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter);
  return texture;
}

class ArcballControl {
  isPointerDown = false;
  rotationVelocity = 0;
  EPSILON = 0.1;

  constructor(canvas, updateCallback) {
    const { quat, vec2, vec3 } = window.glMatrix || {};
    this.canvas = canvas;
    this.updateCallback = updateCallback || (() => null);

    this.orientation = quat.create();
    this.pointerRotation = quat.create();
    this.rotationAxis = vec3.fromValues(1, 0, 0);
    this.snapDirection = vec3.fromValues(0, 0, -1);
    this.snapTargetDirection = null;
    this.IDENTITY_QUAT = quat.create();

    this.pointerPos = vec2.create();
    this.previousPointerPos = vec2.create();
    this._rotationVelocity = 0;
    this._combinedQuat = quat.create();

    canvas.addEventListener('pointerdown', e => {
      const rect = canvas.getBoundingClientRect();
      vec2.set(this.pointerPos, e.clientX - rect.left, e.clientY - rect.top);
      vec2.copy(this.previousPointerPos, this.pointerPos);
      this.isPointerDown = true;
      try { canvas.setPointerCapture(e.pointerId); } catch(err){}
    });

    const onPointerUp = (e) => {
      this.isPointerDown = false;
      try { if (e && e.pointerId) canvas.releasePointerCapture(e.pointerId); } catch(err){}
    };
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('pointerup', onPointerUp);

    canvas.addEventListener('pointermove', e => {
      if (this.isPointerDown) {
        const rect = canvas.getBoundingClientRect();
        vec2.set(this.pointerPos, e.clientX - rect.left, e.clientY - rect.top);
      }
    });

    canvas.style.touchAction = 'none';
  }

  update(deltaTime, targetFrameDuration = 16) {
    const { quat, vec2, vec3 } = window.glMatrix || {};
    const timeScale = deltaTime / targetFrameDuration + 0.00001;
    let angleFactor = timeScale;
    let snapRotation = quat.create();

    if (this.isPointerDown) {
      this.snapTargetDirection = null;
      const INTENSITY = 0.3 * timeScale;
      const ANGLE_AMPLIFICATION = 5 / timeScale;

      const midPointerPos = vec2.sub(vec2.create(), this.pointerPos, this.previousPointerPos);
      vec2.scale(midPointerPos, midPointerPos, INTENSITY);

      if (vec2.sqrLen(midPointerPos) > this.EPSILON) {
        vec2.add(midPointerPos, this.previousPointerPos, midPointerPos);

        const p = this.project(midPointerPos);
        const q = this.project(this.previousPointerPos);
        const a = vec3.normalize(vec3.create(), p);
        const b = vec3.normalize(vec3.create(), q);

        vec2.copy(this.previousPointerPos, midPointerPos);

        angleFactor *= ANGLE_AMPLIFICATION;

        this.quatFromVectors(a, b, this.pointerRotation, angleFactor);
      } else {
        quat.slerp(this.pointerRotation, this.pointerRotation, this.IDENTITY_QUAT, INTENSITY);
      }
    } else {
      const INTENSITY = 0.1 * timeScale;
      quat.slerp(this.pointerRotation, this.pointerRotation, this.IDENTITY_QUAT, INTENSITY);

      if (this.snapTargetDirection) {
        const SNAPPING_INTENSITY = 0.2;
        const a = this.snapTargetDirection;
        const b = this.snapDirection;
        const sqrDist = vec3.squaredDistance(a, b);
        const distanceFactor = Math.max(0.1, 1 - sqrDist * 10);
        angleFactor *= SNAPPING_INTENSITY * distanceFactor;
        this.quatFromVectors(a, b, snapRotation, angleFactor);
      }
    }

    const combinedQuat = quat.multiply(quat.create(), snapRotation, this.pointerRotation);
    this.orientation = quat.multiply(quat.create(), combinedQuat, this.orientation);
    quat.normalize(this.orientation, this.orientation);

    const RA_INTENSITY = 0.8 * timeScale;
    quat.slerp(this._combinedQuat, this._combinedQuat, combinedQuat, RA_INTENSITY);
    quat.normalize(this._combinedQuat, this._combinedQuat);

    const rad = Math.acos(Math.max(-1, Math.min(1, this._combinedQuat[3]))) * 2.0;
    const s = Math.sin(rad / 2.0);
    let rv = 0;
    if (s > 0.000001) {
      rv = rad / (2 * Math.PI);
      this.rotationAxis[0] = this._combinedQuat[0] / s;
      this.rotationAxis[1] = this._combinedQuat[1] / s;
      this.rotationAxis[2] = this._combinedQuat[2] / s;
    }

    const RV_INTENSITY = 0.5 * timeScale;
    this._rotationVelocity += (rv - this._rotationVelocity) * RV_INTENSITY;
    this.rotationVelocity = this._rotationVelocity / timeScale;

    this.updateCallback(deltaTime);
  }

  quatFromVectors(a, b, out, angleFactor = 1) {
    const { quat, vec3 } = window.glMatrix || {};
    const axis = vec3.cross(vec3.create(), a, b);
    vec3.normalize(axis, axis);
    const d = Math.max(-1, Math.min(1, vec3.dot(a, b)));
    const angle = Math.acos(d) * angleFactor;
    quat.setAxisAngle(out, axis, angle);
    return { q: out, axis, angle };
  }

  project(pos) {
    const { vec3 } = window.glMatrix || {};
    const r = 2;
    const w = this.canvas.clientWidth || 300;
    const h = this.canvas.clientHeight || 300;
    const s = Math.max(w, h) - 1;

    const x = (2 * pos[0] - w - 1) / s;
    const y = (2 * pos[1] - h - 1) / s;
    let z = 0;
    const xySq = x * x + y * y;
    const rSq = r * r;

    if (xySq <= rSq / 2.0) {
      z = Math.sqrt(rSq - xySq);
    } else {
      z = rSq / Math.sqrt(xySq);
    }
    return vec3.fromValues(-x, y, z);
  }
}

/* ===================================================
   GHOST FIBERS BACKGROUND (WEBGL2)
   =================================================== */
const ghostVertShaderSource = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const ghostFragShaderSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uSpeed;
uniform float uScale;
uniform float uRotation;
uniform float uLayers;
uniform float uWaveAmplitude;
uniform float uWaveFrequency;
uniform float uWaveSpeed;
uniform float uLayerSpeed;
uniform float uTwist;
uniform float uTwistFrequency;
uniform float uTwistSpeed;
uniform float uLineFrequency;
uniform float uLineSpacing;
uniform float uLineSharpness;
uniform float uGlowFalloff;
uniform float uGlowIntensity;
uniform float uBrightness;
uniform float uBlueBoost;
uniform float uVignette;
uniform float uGrain;
uniform float uRotationSpeed;
uniform float uLightMode;
uniform vec3 uLineColor;
uniform vec3 uGlowColor;

out vec4 fragColor;

#define MAX_LAYERS 10

mat2 rotate2d(float angle) {
  float sine = sin(angle);
  float cosine = cos(angle);
  return mat2(cosine, -sine, sine, cosine);
}

float grainHash(vec2 point) {
  point = floor(point);
  float hash = 52.9829189 * fract(dot(point, vec2(0.065, 0.005)));
  return fract(hash);
}

float layeredGrain(vec2 fragmentPixel) {
  vec2 point = mod(fragmentPixel + vec2(uTime * 30.0, -uTime * 21.0), 1024.0);
  vec2 rotated = mat2(0.8, -0.5, 0.5, 0.8) * point;
  float grain = 0.0;
  grain += 0.40 * grainHash(rotated);
  grain += 0.25 * grainHash(rotated * 2.0 + 17.0);
  grain += 0.20 * grainHash(rotated * 4.0 + 47.0);
  grain += 0.10 * grainHash(rotated * 8.0 + 113.0);
  grain += 0.05 * grainHash(rotated * 16.0 + 191.0);
  return grain;
}

void main() {
  vec2 resolution = max(uResolution, vec2(1.0));
  vec2 uv = (2.0 * gl_FragCoord.xy - resolution) / resolution.y;
  float time = uTime * uSpeed;
  vec3 backdrop = mix(vec3(0.035294, 0.011765, 0.078431), vec3(1.0), step(0.5, uLightMode));
  vec3 centerTone = max(uLineColor * 0.85567 - uGlowColor * 0.06186, vec3(0.0));
  vec3 cloudTone = uLineColor * 0.19588 + uGlowColor * 0.2268;
  vec2 p = uv;
  p /= max(uScale, 0.05);
  p = rotate2d(radians(uRotation) + time * uRotationSpeed) * p;
  vec3 color = vec3(0.0);
  float fiberField = 0.0;

  for (int index = 0; index < MAX_LAYERS; index++) {
    float fi = float(index) + 1.0;
    if (fi > uLayers) break;

    p += uWaveAmplitude * sin(p.yx * fi * uWaveFrequency + time * (uWaveSpeed + fi * uLayerSpeed));

    float radius = length(p);
    float polarAngle = atan(p.y, p.x);
    polarAngle += sin(radius * uTwistFrequency - time * uTwistSpeed + fi) * uTwist;
    p = vec2(cos(polarAngle), sin(polarAngle)) * radius;

    float lines = abs(sin(p.x * (uLineFrequency + fi * uLineSpacing) + sin(p.y * 3.0 + time)));
    lines = pow(max(0.0, 1.0 - lines), uLineSharpness);
    fiberField += lines / fi;
    color += uLineColor * lines / fi;

    float glow = exp(-uGlowFalloff * abs(sin(p.x * 3.0 + time + fi)));
    color += uGlowColor * glow * uGlowIntensity / (fi * 2.0);
  }

  float center = exp(-2.2 * dot(uv, uv));
  color += centerTone * center;

  float cloud = exp(-1.5 * length(uv + vec2(sin(time * 0.3) * 0.25, cos(time * 0.25) * 0.18)));
  color += cloudTone * cloud;

  // Aspect-corrected rich vignette
  float aspect = max(1.0, resolution.x / resolution.y);
  vec2 uvAspect = vec2(uv.x / pow(aspect, 0.65), uv.y);
  float vignette = 0.5 - smoothstep(0.35, 1.45, length(uvAspect));
  color *= mix(1.0 - uVignette, 1.0, vignette);
  color = 1.0 - exp(-color * uBrightness);
  color.b *= uBlueBoost;

  vec3 outputColor;
  if (uLightMode > 0.5) {
    float edgeFade = mix(1.0 - uVignette, 1.0, vignette);
    float fibers = pow(smoothstep(0.12, 1.05, fiberField) * edgeFade, 1.5);
    float atmosphere = (center * 0.025 + cloud * 0.015) * edgeFade;
    vec3 fiberInk = mix(backdrop, uLineColor, 0.52);
    vec3 airColor = mix(backdrop, uGlowColor, 0.16);

    outputColor = mix(backdrop, airColor, atmosphere);
    outputColor = mix(outputColor, fiberInk, fibers * 0.3);
  } else {
    outputColor = backdrop + color;
  }

  float noise = (layeredGrain(gl_FragCoord.xy) - 0.5) * uGrain;
  outputColor = clamp(outputColor + noise, 0.0, 1.0);
  fragColor = vec4(outputColor, 1.0);
}
`;

class GhostFibersBackground {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!this.gl) return;

    this.speed = 0.24;
    this.baseScale = 0.87;
    this.rotation = 8.0;
    this.rotationSpeed = 0.25;
    this.layers = 7.0;
    this.waveAmplitude = 0.01;
    this.waveFrequency = 2.95;
    this.waveSpeed = 0.9;
    this.layerSpeed = 0.08;
    this.twist = 0.5;
    this.twistFrequency = 12.0;
    this.twistSpeed = 0.45;
    this.lineFrequency = 10.0;
    this.lineSpacing = 4.0;
    this.lineSharpness = 16.0;
    this.glowFalloff = 9.0;
    this.glowIntensity = 2.4;
    this.brightness = 1.5;
    this.blueBoost = 0.86;
    this.vignette = 1.0;
    this.grain = 0.0;
    this.lightMode = 0.0;
    this.lineColor = new Float32Array([0.164706, 0.090196, 0.470588]); // #2a1778
    this.glowColor = new Float32Array([0.176471, 0.070588, 0.356863]); // #2d125b

    this.init();
  }

  init() {
    const gl = this.gl;
    if (!gl) return;

    this.program = createProgram(gl, [ghostVertShaderSource, ghostFragShaderSource]);
    if (!this.program) return;

    this.uniforms = {
      uResolution: gl.getUniformLocation(this.program, 'uResolution'),
      uTime: gl.getUniformLocation(this.program, 'uTime'),
      uSpeed: gl.getUniformLocation(this.program, 'uSpeed'),
      uScale: gl.getUniformLocation(this.program, 'uScale'),
      uRotation: gl.getUniformLocation(this.program, 'uRotation'),
      uRotationSpeed: gl.getUniformLocation(this.program, 'uRotationSpeed'),
      uLayers: gl.getUniformLocation(this.program, 'uLayers'),
      uWaveAmplitude: gl.getUniformLocation(this.program, 'uWaveAmplitude'),
      uWaveFrequency: gl.getUniformLocation(this.program, 'uWaveFrequency'),
      uWaveSpeed: gl.getUniformLocation(this.program, 'uWaveSpeed'),
      uLayerSpeed: gl.getUniformLocation(this.program, 'uLayerSpeed'),
      uTwist: gl.getUniformLocation(this.program, 'uTwist'),
      uTwistFrequency: gl.getUniformLocation(this.program, 'uTwistFrequency'),
      uTwistSpeed: gl.getUniformLocation(this.program, 'uTwistSpeed'),
      uLineFrequency: gl.getUniformLocation(this.program, 'uLineFrequency'),
      uLineSpacing: gl.getUniformLocation(this.program, 'uLineSpacing'),
      uLineSharpness: gl.getUniformLocation(this.program, 'uLineSharpness'),
      uGlowFalloff: gl.getUniformLocation(this.program, 'uGlowFalloff'),
      uGlowIntensity: gl.getUniformLocation(this.program, 'uGlowIntensity'),
      uBrightness: gl.getUniformLocation(this.program, 'uBrightness'),
      uBlueBoost: gl.getUniformLocation(this.program, 'uBlueBoost'),
      uVignette: gl.getUniformLocation(this.program, 'uVignette'),
      uGrain: gl.getUniformLocation(this.program, 'uGrain'),
      uLightMode: gl.getUniformLocation(this.program, 'uLightMode'),
      uLineColor: gl.getUniformLocation(this.program, 'uLineColor'),
      uGlowColor: gl.getUniformLocation(this.program, 'uGlowColor')
    };

    const triangleData = new Float32Array([-1, -1, 3, -1, -1, 3]);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, triangleData, gl.STATIC_DRAW);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const posLoc = gl.getAttribLocation(this.program, 'position');
    if (posLoc !== -1) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.resize();
  }

  resize() {
    const gl = this.gl;
    if (!gl) return;
    const dpr = 1.0;
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  render(timeSeconds, visualScale = 1.0) {
    const gl = this.gl;
    if (!gl || !this.program) return;

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(this.uniforms.uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(this.uniforms.uTime, timeSeconds);
    gl.uniform1f(this.uniforms.uSpeed, this.speed);

    // Dynamic scale based on sphere activity:
    // At rest -> visualScale is ~1.0 -> dynamicScale is baseScale (0.87, enlarged)
    // When rotating/dragging -> visualScale drops to ~0.55 -> dynamicScale gently contracts to ~0.75 without creating black gaps
    const normalizedZoom = Math.max(0.0, Math.min(1.0, (visualScale - 0.45) / 0.55));
    const dynamicScale = this.baseScale * (0.85 + 0.15 * normalizedZoom);
    gl.uniform1f(this.uniforms.uScale, dynamicScale);

    gl.uniform1f(this.uniforms.uRotation, this.rotation);
    gl.uniform1f(this.uniforms.uRotationSpeed, this.rotationSpeed);
    gl.uniform1f(this.uniforms.uLayers, this.layers);
    gl.uniform1f(this.uniforms.uWaveAmplitude, this.waveAmplitude);
    gl.uniform1f(this.uniforms.uWaveFrequency, this.waveFrequency);
    gl.uniform1f(this.uniforms.uWaveSpeed, this.waveSpeed);
    gl.uniform1f(this.uniforms.uLayerSpeed, this.layerSpeed);
    gl.uniform1f(this.uniforms.uTwist, this.twist);
    gl.uniform1f(this.uniforms.uTwistFrequency, this.twistFrequency);
    gl.uniform1f(this.uniforms.uTwistSpeed, this.twistSpeed);
    gl.uniform1f(this.uniforms.uLineFrequency, this.lineFrequency);
    gl.uniform1f(this.uniforms.uLineSpacing, this.lineSpacing);
    gl.uniform1f(this.uniforms.uLineSharpness, this.lineSharpness);
    gl.uniform1f(this.uniforms.uGlowFalloff, this.glowFalloff);
    gl.uniform1f(this.uniforms.uGlowIntensity, this.glowIntensity);
    gl.uniform1f(this.uniforms.uBrightness, this.brightness);
    gl.uniform1f(this.uniforms.uBlueBoost, this.blueBoost);
    gl.uniform1f(this.uniforms.uVignette, this.vignette);
    gl.uniform1f(this.uniforms.uGrain, this.grain);
    gl.uniform1f(this.uniforms.uLightMode, this.lightMode);
    gl.uniform3fv(this.uniforms.uLineColor, this.lineColor);
    gl.uniform3fv(this.uniforms.uGlowColor, this.glowColor);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    // Keep canvas full bleed without shrinking margins
    this.canvas.style.transform = 'none';
  }
}

class InfiniteGridMenu {
  TARGET_FRAME_DURATION = 1000 / 60;
  SPHERE_RADIUS = 2;

  time = 0;
  deltaTime = 0;
  deltaFrames = 0;
  frames = 0;

  nearestVertexIndex = null;
  smoothRotationVelocity = 0;
  scaleFactor = 1.0;
  movementActive = false;

  constructor(canvas, items, onActiveItemChange, onMovementChange, onInit = null, scale = 1.0) {
    const { mat4, vec3 } = window.glMatrix || {};
    this.canvas = canvas;
    this.items = items || [];
    this.onActiveItemChange = onActiveItemChange || (() => {});
    this.onMovementChange = onMovementChange || (() => {});
    this.scaleFactor = scale;

    const ghostCanvas = document.getElementById('ghost-fibers-canvas');
    if (ghostCanvas) {
      this.ghostFibers = new GhostFibersBackground(ghostCanvas);
    }

    this.camera = {
      matrix: mat4.create(),
      near: 0.1,
      far: 40,
      fov: Math.PI / 4,
      aspect: 1,
      position: vec3.fromValues(0, 0, 3 * scale),
      up: vec3.fromValues(0, 1, 0),
      matrices: {
        view: mat4.create(),
        projection: mat4.create(),
        inversProjection: mat4.create()
      }
    };

    this.init(onInit);
  }

  resize() {
    const { vec2 } = window.glMatrix || {};
    this.viewportSize = vec2.set(this.viewportSize || vec2.create(), this.canvas.clientWidth, this.canvas.clientHeight);
    const gl = this.gl;
    if (!gl) return;
    const needsResize = resizeCanvasToDisplaySize(gl.canvas);
    if (needsResize) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }
    const isMobile = window.innerWidth <= 768;
    this.scaleFactor = isMobile ? 1.25 : 1.0;
    this.updateProjectionMatrix(gl);

    if (this.ghostFibers) {
      this.ghostFibers.resize();
    }
  }

  start() {
    if (this.isRunning || !this.gl) return;
    this.isRunning = true;
    this.time = performance.now();
    this.run(this.time);
  }

  stop() {
    this.isRunning = false;
    cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
  }

  run(time = 0) {
    if (!this.isRunning) return;
    this.deltaTime = Math.min(32, time - this.time);
    this.time = time;
    this.deltaFrames = this.deltaTime / this.TARGET_FRAME_DURATION;
    this.frames += this.deltaFrames;

    this.animate(this.deltaTime);
    this.render();

    this.animationFrame = requestAnimationFrame(t => this.run(t));
  }

  init(onInit) {
    const { mat4 } = window.glMatrix || {};
    this.gl = this.canvas.getContext('webgl2', { antialias: true, alpha: true });
    const gl = this.gl;
    if (!gl) {
      console.warn('WebGL2 not supported on this device');
      return;
    }

    const { vec2 } = window.glMatrix || {};
    this.viewportSize = vec2.fromValues(this.canvas.clientWidth, this.canvas.clientHeight);
    this.drawBufferSize = vec2.clone(this.viewportSize);

    this.discProgram = createProgram(gl, [discVertShaderSource, discFragShaderSource], null, {
      aModelPosition: 0,
      aModelNormal: 1,
      aModelUvs: 2,
      aInstanceMatrix: 3
    });

    this.discLocations = {
      aModelPosition: gl.getAttribLocation(this.discProgram, 'aModelPosition'),
      aModelUvs: gl.getAttribLocation(this.discProgram, 'aModelUvs'),
      aInstanceMatrix: gl.getAttribLocation(this.discProgram, 'aInstanceMatrix'),
      uWorldMatrix: gl.getUniformLocation(this.discProgram, 'uWorldMatrix'),
      uViewMatrix: gl.getUniformLocation(this.discProgram, 'uViewMatrix'),
      uProjectionMatrix: gl.getUniformLocation(this.discProgram, 'uProjectionMatrix'),
      uCameraPosition: gl.getUniformLocation(this.discProgram, 'uCameraPosition'),
      uScaleFactor: gl.getUniformLocation(this.discProgram, 'uScaleFactor'),
      uRotationAxisVelocity: gl.getUniformLocation(this.discProgram, 'uRotationAxisVelocity'),
      uTex: gl.getUniformLocation(this.discProgram, 'uTex'),
      uFrames: gl.getUniformLocation(this.discProgram, 'uFrames'),
      uItemCount: gl.getUniformLocation(this.discProgram, 'uItemCount'),
      uAtlasSize: gl.getUniformLocation(this.discProgram, 'uAtlasSize')
    };

    this.discGeo = new GalleryDiscGeometry(56, 1);
    this.discBuffers = this.discGeo.data;
    this.discVAO = makeVertexArray(
      gl,
      [
        [makeBuffer(gl, this.discBuffers.vertices, gl.STATIC_DRAW), this.discLocations.aModelPosition, 3],
        [makeBuffer(gl, this.discBuffers.uvs, gl.STATIC_DRAW), this.discLocations.aModelUvs, 2]
      ],
      this.discBuffers.indices
    );

    this.icoGeo = new GalleryIcosahedronGeometry();
    this.icoGeo.spherize(this.SPHERE_RADIUS);
    this.instancePositions = this.icoGeo.vertices.map(v => v.position);
    this.DISC_INSTANCE_COUNT = this.icoGeo.vertices.length;
    this.initDiscInstances(this.DISC_INSTANCE_COUNT);

    this.worldMatrix = mat4.create();
    this.initTexture();

    this.control = new ArcballControl(this.canvas, deltaTime => this.onControlUpdate(deltaTime));

    this.updateCameraMatrix();
    this.updateProjectionMatrix(gl);
    this.resize();

    if (this.items.length > 0) {
      const initialNearest = this.findNearestVertexIndex();
      const initialItem = VERTEX_TO_ITEM[initialNearest % 12] % this.items.length;
      this.onActiveItemChange(initialItem);
    }

    if (onInit) onInit(this);
  }

  initTexture() {
    const gl = this.gl;
    this.tex = createAndSetupTexture(gl, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE);

    const itemCount = Math.max(1, this.items.length);
    this.atlasSize = Math.ceil(Math.sqrt(itemCount));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const cellSize = 512;

    canvas.width = this.atlasSize * cellSize;
    canvas.height = this.atlasSize * cellSize;

    // Fill placeholder
    ctx.fillStyle = '#100520';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);

    Promise.all(
      this.items.map(
        item =>
          new Promise(resolve => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => {
              const errCanvas = document.createElement('canvas');
              errCanvas.width = 512; errCanvas.height = 512;
              const errCtx = errCanvas.getContext('2d');
              errCtx.fillStyle = '#1c0c2e';
              errCtx.fillRect(0, 0, 512, 512);
              resolve(errCanvas);
            };
            img.src = item.image.replace('images/gallery/', 'images/gallery/previews/v1/').replace(/\.jpg$/, '.webp');
          })
      )
    ).then(images => {
      images.forEach((img, i) => {
        const x = (i % this.atlasSize) * cellSize;
        const y = Math.floor(i / this.atlasSize) * cellSize;

        const iw = img.naturalWidth || img.width || 512;
        const ih = img.naturalHeight || img.height || 512;
        const aspect = iw / ih;
        let sx = 0, sy = 0, sw = iw, sh = ih;
        if (aspect > 1) {
          sw = ih;
          sx = (iw - sw) / 2;
        } else {
          sh = iw;
          sy = (ih - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, cellSize, cellSize);
      });

      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
  }

  initDiscInstances(count) {
    const { mat4 } = window.glMatrix || {};
    const gl = this.gl;
    this.discInstances = {
      matricesArray: new Float32Array(count * 16),
      matrices: [],
      buffer: gl.createBuffer()
    };
    for (let i = 0; i < count; ++i) {
      const instanceMatrixArray = new Float32Array(this.discInstances.matricesArray.buffer, i * 16 * 4, 16);
      instanceMatrixArray.set(mat4.create());
      this.discInstances.matrices.push(instanceMatrixArray);
    }
    gl.bindVertexArray(this.discVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.discInstances.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.discInstances.matricesArray.byteLength, gl.DYNAMIC_DRAW);
    const mat4AttribSlotCount = 4;
    const bytesPerMatrix = 16 * 4;
    for (let j = 0; j < mat4AttribSlotCount; ++j) {
      const loc = this.discLocations.aInstanceMatrix + j;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, bytesPerMatrix, j * 4 * 4);
      gl.vertexAttribDivisor(loc, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindVertexArray(null);
  }

  animate(deltaTime) {
    const { mat4, vec3 } = window.glMatrix || {};
    const gl = this.gl;
    this.control.update(deltaTime, this.TARGET_FRAME_DURATION);

    let positions = this.instancePositions.map(p => vec3.transformQuat(vec3.create(), p, this.control.orientation));
    const isMobile = window.innerWidth <= 768;
    const baseScale = isMobile ? 0.38 : 0.44;
    const SCALE_INTENSITY = 0.42;
    positions.forEach((p, ndx) => {
      const s = (Math.abs(p[2]) / this.SPHERE_RADIUS) * SCALE_INTENSITY + (1 - SCALE_INTENSITY);
      const finalScale = s * baseScale;
      const matrix = mat4.create();
      mat4.multiply(matrix, matrix, mat4.fromTranslation(mat4.create(), vec3.negate(vec3.create(), p)));
      mat4.multiply(matrix, matrix, mat4.targetTo(mat4.create(), [0, 0, 0], p, [0, 1, 0]));
      mat4.multiply(matrix, matrix, mat4.fromScaling(mat4.create(), [finalScale, finalScale, finalScale]));
      mat4.multiply(matrix, matrix, mat4.fromTranslation(mat4.create(), [0, 0, -this.SPHERE_RADIUS]));

      mat4.copy(this.discInstances.matrices[ndx], matrix);
    });

    gl.bindBuffer(gl.ARRAY_BUFFER, this.discInstances.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.discInstances.matricesArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    this.smoothRotationVelocity = this.control.rotationVelocity;
  }

  render() {
    if (this.ghostFibers) {
      const currentCameraZ = this.camera.position[2];
      const targetRestZ = 3.0 * this.scaleFactor;
      // When sphere is NOT rotating -> visualScale is 1.0 (enlarged)
      // When sphere IS rotating -> visualScale decreases to ~0.55 (shrunk like the sphere)
      const visualScale = targetRestZ / Math.max(0.1, currentCameraZ);
      this.ghostFibers.render(this.time / 1000, visualScale);
    }

    const gl = this.gl;
    gl.useProgram(this.discProgram);

    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.uniformMatrix4fv(this.discLocations.uWorldMatrix, false, this.worldMatrix);
    gl.uniformMatrix4fv(this.discLocations.uViewMatrix, false, this.camera.matrices.view);
    gl.uniformMatrix4fv(this.discLocations.uProjectionMatrix, false, this.camera.matrices.projection);
    gl.uniform3f(
      this.discLocations.uCameraPosition,
      this.camera.position[0],
      this.camera.position[1],
      this.camera.position[2]
    );
    gl.uniform4f(
      this.discLocations.uRotationAxisVelocity,
      this.control.rotationAxis[0],
      this.control.rotationAxis[1],
      this.control.rotationAxis[2],
      this.smoothRotationVelocity * 1.1
    );

    gl.uniform1i(this.discLocations.uItemCount, this.items.length);
    gl.uniform1i(this.discLocations.uAtlasSize, this.atlasSize);

    if (this.discLocations.uFrames) gl.uniform1f(this.discLocations.uFrames, this.frames);
    if (this.discLocations.uScaleFactor) gl.uniform1f(this.discLocations.uScaleFactor, this.scaleFactor);
    gl.uniform1i(this.discLocations.uTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);

    gl.bindVertexArray(this.discVAO);
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      this.discBuffers.indices.length,
      gl.UNSIGNED_SHORT,
      0,
      this.DISC_INSTANCE_COUNT
    );
  }

  updateCameraMatrix() {
    const { mat4 } = window.glMatrix || {};
    mat4.targetTo(this.camera.matrix, this.camera.position, [0, 0, 0], this.camera.up);
    mat4.invert(this.camera.matrices.view, this.camera.matrix);
  }

  updateProjectionMatrix(gl) {
    const { mat4 } = window.glMatrix || {};
    this.camera.aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    const height = this.SPHERE_RADIUS * 0.35;
    const distance = this.camera.position[2];
    if (this.camera.aspect > 1) {
      this.camera.fov = 2 * Math.atan(height / distance);
    } else {
      this.camera.fov = 2 * Math.atan(height / this.camera.aspect / distance);
    }
    mat4.perspective(
      this.camera.matrices.projection,
      this.camera.fov,
      this.camera.aspect,
      this.camera.near,
      this.camera.far
    );
    mat4.invert(this.camera.matrices.inversProjection, this.camera.matrices.projection);
  }

  onControlUpdate(deltaTime) {
    const { vec3 } = window.glMatrix || {};
    const timeScale = deltaTime / this.TARGET_FRAME_DURATION + 0.0001;
    let damping = 5 / timeScale;
    let cameraTargetZ = 3 * this.scaleFactor;

    const isMoving = this.control.isPointerDown || Math.abs(this.smoothRotationVelocity) > 0.008;

    if (isMoving !== this.movementActive) {
      this.movementActive = isMoving;
      this.onMovementChange(isMoving);
    }

    if (!this.control.isPointerDown) {
      const nearestVertexIndex = this.findNearestVertexIndex();
      const itemIndex = VERTEX_TO_ITEM[nearestVertexIndex % 12] % Math.max(1, this.items.length);
      this.onActiveItemChange(itemIndex);
      const snapDirection = vec3.normalize(vec3.create(), this.getVertexWorldPosition(nearestVertexIndex));
      this.control.snapTargetDirection = snapDirection;
    } else {
      this.control.snapTargetDirection = null;
      cameraTargetZ += this.control.rotationVelocity * 80 + 2.5;
      damping = 7 / timeScale;
    }

    this.camera.position[2] += (cameraTargetZ - this.camera.position[2]) / damping;
    this.updateCameraMatrix();
  }

  findNearestVertexIndex() {
    const { quat, vec3 } = window.glMatrix || {};
    const n = this.control.snapDirection;
    const inversOrientation = quat.conjugate(quat.create(), this.control.orientation);
    const nt = vec3.transformQuat(vec3.create(), n, inversOrientation);

    let maxD = -1;
    let nearestVertexIndex = 0;
    for (let i = 0; i < this.instancePositions.length; ++i) {
      const d = vec3.dot(nt, this.instancePositions[i]);
      if (d > maxD) {
        maxD = d;
        nearestVertexIndex = i;
      }
    }
    return nearestVertexIndex;
  }

  getVertexWorldPosition(index) {
    const { vec3 } = window.glMatrix || {};
    const nearestVertexPos = this.instancePositions[index];
    return vec3.transformQuat(vec3.create(), nearestVertexPos, this.control.orientation);
  }
}

// Gallery Lightbox Controller
let galleryLightboxIndex = 0;
let galleryLightboxTrigger = null;
function openGalleryLightbox(index) {
    const lb = document.getElementById('gallery-lightbox');
    const lbImg = document.getElementById('lightbox-img');
    const lbTag = document.getElementById('lightbox-tag');
    const lbTitle = document.getElementById('lightbox-title');
    if (!lb || !lbImg) return;

    if (!lb.classList.contains('active')) galleryLightboxTrigger = document.activeElement;
    galleryLightboxIndex = (index + GALLERY_ITEMS.length) % GALLERY_ITEMS.length;
    const item = GALLERY_ITEMS[galleryLightboxIndex];
    lbImg.src = item.image.replace('images/gallery/', 'images/gallery/full/v1/').replace(/\.jpg$/, '.webp');
    lbImg.alt = item.title;
    if (lbTag) lbTag.textContent = item.badge;
    if (lbTitle) lbTitle.textContent = item.title;
    lb.classList.add('active');
    lb.inert = false;
    lb.removeAttribute('aria-hidden');
    document.body.style.overflow = 'hidden';
    if (!lb.contains(document.activeElement)) document.getElementById('lightbox-close-btn')?.focus();
}

function closeGalleryLightbox() {
    const lb = document.getElementById('gallery-lightbox');
    if (!lb || !lb.classList.contains('active')) return;
    lb.classList.remove('active');
    if (lb.contains(document.activeElement)) galleryLightboxTrigger?.focus({ preventScroll: true });
    lb.inert = true;
    lb.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
}

document.addEventListener('DOMContentLoaded', () => {
    // Lightbox events
    document.getElementById('lightbox-close-btn')?.addEventListener('click', closeGalleryLightbox);
    document.querySelector('.lightbox-backdrop')?.addEventListener('click', closeGalleryLightbox);
    document.getElementById('lightbox-prev-btn')?.addEventListener('click', () => openGalleryLightbox(galleryLightboxIndex - 1));
    document.getElementById('lightbox-next-btn')?.addEventListener('click', () => openGalleryLightbox(galleryLightboxIndex + 1));
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeGalleryLightbox();
        if (document.getElementById('gallery-lightbox')?.classList.contains('active')) {
            if (e.key === 'ArrowLeft') { e.preventDefault(); openGalleryLightbox(galleryLightboxIndex - 1); }
            if (e.key === 'ArrowRight') { e.preventDefault(); openGalleryLightbox(galleryLightboxIndex + 1); }
            if (e.key === 'Tab') {
                const first = document.getElementById('lightbox-close-btn');
                const last = document.getElementById('lightbox-next-btn');
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        }
    });

    // Initialize 3D Infinite Grid Menu
    const canvas = document.getElementById('infinite-grid-menu-canvas');
    if (!canvas) return;

    let activeItemIndex = 0;
    const titleBox = document.getElementById('gallery-title-box');
    const descBox = document.getElementById('gallery-desc-box');
    const actionBtn = document.getElementById('gallery-action-btn');
    const badgeEl = document.getElementById('gallery-face-badge');
    const titleEl = document.getElementById('gallery-face-title');
    const descEl = document.getElementById('gallery-face-desc');

    const handleActiveItem = (index) => {
        const itemIndex = index % GALLERY_ITEMS.length;
        activeItemIndex = itemIndex;
        const item = GALLERY_ITEMS[itemIndex];
        if (!item) return;

        if (badgeEl) badgeEl.textContent = item.badge;
        if (titleEl) titleEl.textContent = item.title;
        if (descEl) descEl.textContent = item.description;
    };

    const handleMovementChange = (isMoving) => {
        if (isMoving) {
            if (titleBox) { titleBox.classList.remove('active'); titleBox.classList.add('inactive'); }
            if (descBox) { descBox.classList.remove('active'); descBox.classList.add('inactive'); }
            if (actionBtn) { actionBtn.classList.remove('active'); actionBtn.classList.add('inactive'); }
        } else {
            if (titleBox) { titleBox.classList.remove('inactive'); titleBox.classList.add('active'); }
            if (descBox) { descBox.classList.remove('inactive'); descBox.classList.add('active'); }
            if (actionBtn) { actionBtn.classList.remove('inactive'); actionBtn.classList.add('active'); }
        }
    };

    if (actionBtn) {
        actionBtn.addEventListener('click', () => {
            openGalleryLightbox(activeItemIndex);
        });
    }

    let sketch = null;
    let galleryVisible = false;
    let initialization = null;
    const gallerySec = document.getElementById('gallery');

    const updateGallery = () => {
        if (!sketch) return;
        if (galleryVisible && !document.hidden) {
            sketch.resize();
            sketch.start();
        } else {
            sketch.stop();
        }
    };

    const initializeGallery = () => {
        if (initialization) return initialization;
        initialization = (async () => {
            if (!window.glMatrix) {
                await new Promise((resolve, reject) => {
                    const dependency = document.createElement('script');
                    dependency.src = 'gl-matrix-min.js';
                    dependency.onload = resolve;
                    dependency.onerror = () => {
                        dependency.remove();
                        reject(new Error('Gallery dependency could not be loaded'));
                    };
                    document.head.appendChild(dependency);
                });
            }
            sketch = new InfiniteGridMenu(
                canvas, GALLERY_ITEMS, handleActiveItem, handleMovementChange,
                null, window.innerWidth <= 768 ? 1.25 : 1.0
            );
            updateGallery();
        })().catch(error => {
            initialization = null;
            console.warn('Gallery initialization:', error.message);
        });
        return initialization;
    };

    window.addEventListener('resize', updateGallery);
    document.addEventListener('visibilitychange', updateGallery);

    if (gallerySec && 'IntersectionObserver' in window) {
        // Prepare textures shortly before the gallery enters the viewport.
        const preloadObserver = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) initializeGallery();
        }, { rootMargin: '300px' });
        preloadObserver.observe(gallerySec);
        new IntersectionObserver(entries => {
            galleryVisible = entries[0].isIntersecting;
            if (galleryVisible) initializeGallery();
            updateGallery();
        }).observe(gallerySec);
    } else {
        galleryVisible = true;
        initializeGallery();
    }
});

// FAQ Accordion Script
document.addEventListener('DOMContentLoaded', () => {
    const faqItems = document.querySelectorAll('.faq-item');
    faqItems.forEach(item => {
        const btn = item.querySelector('.faq-question');
        if (btn) {
            btn.addEventListener('click', () => {
                const isActive = item.classList.contains('active');
                
                // Close all other items for a clean accordion effect
                faqItems.forEach(otherItem => {
                    otherItem.classList.remove('active');
                });
                
                // Toggle current item
                if (!isActive) {
                    item.classList.add('active');
                }
            });
        }
    });
});





// Pause decorative CSS animations outside the visible section and in hidden tabs.
document.addEventListener('DOMContentLoaded', () => {
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => entry.target.classList.toggle('is-offscreen', !entry.isIntersecting));
        });
        document.querySelectorAll('.scroll-section').forEach(section => observer.observe(section));
    }
    const updateVisibility = () => document.body.classList.toggle('page-hidden', document.hidden);
    document.addEventListener('visibilitychange', updateVisibility);
    updateVisibility();

    // Плавное перелистывание секций с первого щелчка колеса мыши (устраняет отскок CSS scroll-snap)
    const scrollContainer = document.querySelector('.scroll-container');
    const scrollSections = Array.from(document.querySelectorAll('.scroll-container > .scroll-section'));
    if (scrollContainer && scrollSections.length > 1) {
        let isPaging = false;
        let pagingRaf = null;
        let wheelCooldownUntil = 0;

        function getCurrentSectionIndex() {
            const scrollTop = scrollContainer.scrollTop;
            let closestIdx = 0;
            let minDist = Infinity;
            for (let i = 0; i < scrollSections.length; i++) {
                const dist = Math.abs(scrollSections[i].offsetTop - scrollTop);
                if (dist < minDist) {
                    minDist = dist;
                    closestIdx = i;
                }
            }
            return closestIdx;
        }

        function smoothScrollToSection(targetIndex) {
            const clamped = Math.max(0, Math.min(scrollSections.length - 1, targetIndex));
            const targetTop = scrollSections[clamped].offsetTop;
            const startTop = scrollContainer.scrollTop;
            const distance = targetTop - startTop;
            if (Math.abs(distance) < 2) return;

            if (pagingRaf) cancelAnimationFrame(pagingRaf);
            isPaging = true;
            scrollContainer.style.scrollSnapType = 'none';
            scrollContainer.style.scrollBehavior = 'auto';

            const duration = 560;
            const startTime = performance.now();

            function step(now) {
                const elapsed = now - startTime;
                const progress = Math.min(1, elapsed / duration);
                // easeOutCubic
                const eased = 1 - Math.pow(1 - progress, 3);
                scrollContainer.scrollTop = startTop + distance * eased;

                if (progress < 1) {
                    pagingRaf = requestAnimationFrame(step);
                } else {
                    scrollContainer.scrollTop = targetTop;
                    scrollContainer.style.scrollSnapType = '';
                    scrollContainer.style.scrollBehavior = '';
                    isPaging = false;
                    pagingRaf = null;
                }
            }
            pagingRaf = requestAnimationFrame(step);
        }

        scrollContainer.addEventListener('wheel', (e) => {
            if (window.innerWidth <= 900) return;
            if (e.ctrlKey || Math.abs(e.deltaY) < 4) return;
            if (document.querySelector('.gallery-lightbox.active, .modal-overlay.active')) return;

            // Если курсор над внутренним прокручиваемым блоком, сначала даём прокрутить его
            let el = e.target;
            while (el && el !== scrollContainer) {
                const st = getComputedStyle(el);
                if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
                    const atTop = el.scrollTop <= 0;
                    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
                    if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) return;
                }
                el = el.parentElement;
            }

            e.preventDefault();
            const now = performance.now();
            if (isPaging || now < wheelCooldownUntil) return;

            const dir = e.deltaY > 0 ? 1 : -1;
            const currentIdx = getCurrentSectionIndex();
            const nextIdx = Math.max(0, Math.min(scrollSections.length - 1, currentIdx + dir));
            if (nextIdx === currentIdx) return;

            wheelCooldownUntil = now + 620;
            smoothScrollToSection(nextIdx);
        }, { passive: false });

        // Единая функция плавного перехода для OptionWheel и якорных ссылок
        window.__waveScrollToSection = (targetEl) => {
            const idx = scrollSections.indexOf(targetEl);
            if (idx !== -1 && window.innerWidth > 900) {
                smoothScrollToSection(idx);
            } else if (targetEl) {
                scrollContainer.scrollTo({ top: targetEl.offsetTop, behavior: 'smooth' });
            }
        };
    }

    // Ленивая загрузка фонового GIF футера (LM4p.gif, 360 КБ) при приближении к #footer
    const footerBg = document.querySelector('.footer-bg-gif');
    const footerSec = document.getElementById('footer');
    if (footerBg && footerSec) {
        if ('IntersectionObserver' in window) {
            const footerObs = new IntersectionObserver(entries => {
                if (entries[0].isIntersecting) {
                    footerBg.classList.add('is-loaded');
                    footerObs.disconnect();
                }
            }, { rootMargin: '400px' });
            footerObs.observe(footerSec);
        } else {
            footerBg.classList.add('is-loaded');
        }
    }

    // ===================================================
    // ПОРТФОЛИО: УМНАЯ СТУДИЙНАЯ КОНСОЛЬ ПРИМЕРОВ РАБОТ (#works)
    // ===================================================
    const worksListEl = document.getElementById('works-list');
    const worksAudio = document.getElementById('works-audio');
    const worksPlayBtn = document.getElementById('works-play-btn');
    const worksPrevBtn = document.getElementById('works-prev-btn');
    const worksNextBtn = document.getElementById('works-next-btn');
    const worksPlayIcon = document.getElementById('works-play-icon');
    const worksPauseIcon = document.getElementById('works-pause-icon');
    const worksDiscIcon = document.getElementById('works-disc-icon');
    const worksNowTitle = document.getElementById('works-now-title');
    const worksNowMeta = document.getElementById('works-now-meta');
    const worksCounter = document.getElementById('works-counter');
    const worksStateText = document.getElementById('works-state-text');
    const worksTrackNote = document.getElementById('works-track-note');
    const worksCurTime = document.getElementById('works-cur-time');
    const worksDurTime = document.getElementById('works-dur-time');
    const worksWaveWrap = document.getElementById('works-waveform-wrap');
    const worksWaveCanvas = document.getElementById('works-wave-canvas');
    const worksWaveCursor = document.getElementById('works-wave-cursor');
    const worksWaveTooltip = document.getElementById('works-wave-tooltip');
    const worksProgressFill = document.getElementById('works-progress-fill');
    const worksProgressHandle = document.getElementById('works-progress-handle');
    const worksVolSlider = document.getElementById('works-vol-slider');
    const worksMuteBtn = document.getElementById('works-mute-btn');
    const worksVolIconOn = document.getElementById('works-vol-icon-on');
    const worksVolIconOff = document.getElementById('works-vol-icon-off');
    const worksStatus = document.getElementById('works-status');
    const worksFilterBtns = Array.from(document.querySelectorAll('.works-filter-btn'));

    if (worksListEl && worksAudio && worksPlayBtn) {
        const FALLBACK_WORKS = [
            { id: 'yaroslave-happy', title: 'happy (prod. by illbeinside)', artist: 'Yaroslave', category: 'mix', categoryLabel: 'Электро-хаус / Мем-рейв', bpm: '192 kbps', duration: 78.6, note: 'Релиз из отзывов • прямая клубная бочка, жирный бас, вокальные чопы и легендарные реплики Ярослава', tags: ['Electro House', 'prod. by illbeinside'], src: 'audio/works/yaroslave%20-%20happy%20(prod%20by%20illbeinside).mp3', peaks: [63,51,37,36,33,38,53,47,44,47,47,52,89,95,90,91,91,89,92,93,91,91,90,56,89,91,92,91,81,73,88,92,93,91,88,91,79,66,66,73,66,58,73,66,73,73,67,62,90,91,92,93,86,91,94,90,92,93,88,51,30,17,16,16] },
            { id: 'moonlight', title: 'moonlight', artist: 'IllBEINSIDE / WaveMusic', category: 'dnb', categoryLabel: 'Liquid Drum & Bass', bpm: '320 kbps', duration: 49.6, note: 'Космическое эмбиент-интро с вокальным сэмплом и взрывной переход в быстрый атмосферный Liquid DnB', tags: ['Liquid DnB', 'Atmospheric'], src: 'audio/works/moonlight.mp3', peaks: [69,69,72,56,77,65,70,51,41,35,36,34,35,34,33,61,67,77,64,72,74,72,61,73,71,75,59,75,72,72,60,92,86,94,87,90,91,92,87,95,86,93,89,93,90,90,71,74,78,64,76,78,76,61,77,75,78,62,82,72,77,58,39,26] },
            { id: 'opiumax', title: 'opiumax', artist: 'IllBEINSIDE / WaveMusic', category: 'dnb', categoryLabel: 'Trap → Jungle / Breakbeat', bpm: '320 kbps', duration: 69.5, note: 'Двойная структура: мелодичный синт-трэп в начале, космическая яма на арпеджио и резкий брейкбит-свитч', tags: ['Beat Switch', 'Jungle / DnB'], src: 'audio/works/opiumax.mp3', peaks: [17,17,19,20,42,82,77,75,76,77,79,75,74,75,76,78,75,74,75,77,79,76,75,75,69,53,48,51,62,59,50,49,49,49,53,48,48,48,43,95,67,73,82,80,81,68,73,82,80,81,67,75,82,80,79,68,76,81,80,49,45,37,29,19] },
            { id: 'backspace-master', title: 'backspace (Final Master)', artist: 'IllBEINSIDE(WPM)', category: 'mix', categoryLabel: 'Phonk / Dark Trap Master', bpm: '120 BPM', duration: 38.6, note: 'Финальный мастер из A/B-стенда • мемфис-вокал, плотный фонк-ковбелл, аналоговая сатурация и 3D стерео-база', tags: ['Phonk', '24-bit Master'], src: 'audio/demo_mastered.mp3', peaks: [57,59,64,63,66,60,68,62,59,65,65,62,66,67,68,64,65,69,66,68,90,91,72,88,91,89,89,87,87,95,89,90,91,92,88,84,82,90,89,85,66,65,65,62,63,62,84,88,87,77,88,90,90,52,32,24,20,18,17,17,17,16,16,16] },
            { id: 'm1k-ttg', title: 'ТТГ (prod. WaveMusic)', artist: 'M1klussshevskiy', category: 'mix', categoryLabel: 'SoundCloud Рэп / Трэп', bpm: '140 BPM', duration: 170.0, note: 'Релиз артиста из отзывов • запись вокала, автотюн, сведение с перегруженным трэп-битом и мастеринг', tags: ['Запись вокала', 'Релиз из отзывов'], src: 'audio/m1klussshevskiy_ttg.mp3', peaks: [69,69,71,54,86,45,83,44,93,82,82,61,72,88,81,81,85,86,86,88,70,72,51,85,55,95,83,83,61,71,68,80,79,90,85,85,86,73,83,59,71,75,68,75,83,84,90,81,83,83,67,83,84,85,75,72,36,86,38,74,44,86,34,52] }
        ];

        const NUM_BARS = 64;
        const currentBars = new Array(NUM_BARS).fill(0.45);
        const targetBars = new Array(NUM_BARS).fill(0.45);
        const decodedPeaksCache = new Map();

        let allTracks = [];
        let activeFilter = 'all';
        let currentTrackId = null;
        let worksAudioCtx = null;
        let worksAnalyser = null;
        let worksDataArray = null;
        let hoverRatio = null;
        let pendingSeekRatio = null;
        let lastNonZeroVolume = worksVolSlider ? Number(worksVolSlider.value) || 0.85 : 0.85;
        let refreshWorksWave = () => {};

        worksAudio.volume = lastNonZeroVolume;

        const fmtTime = (sec) => {
            if (!Number.isFinite(sec) || sec < 0) return '0:00';
            const m = Math.floor(sec / 60);
            const s = Math.floor(sec % 60);
            return `${m}:${s < 10 ? '0' : ''}${s}`;
        };

        const pad2 = (n) => (n < 10 ? `0${n}` : String(n));

        const getVisibleTracks = () => activeFilter === 'all'
            ? allTracks
            : allTracks.filter(t => t.category === activeFilter);

        const getCurrentTrack = () => allTracks.find(t => t.id === currentTrackId) || null;

        const getEffectiveDuration = () => {
            if (Number.isFinite(worksAudio.duration) && worksAudio.duration > 0) return worksAudio.duration;
            const tr = getCurrentTrack();
            return tr && Number.isFinite(tr.duration) && tr.duration > 0 ? tr.duration : 0;
        };

        function setTargetBarsFromPeaks(peaks, immediate) {
            if (!Array.isArray(peaks) || !peaks.length) return;
            for (let i = 0; i < NUM_BARS; i++) {
                const idx = Math.min(peaks.length - 1, Math.floor((i / NUM_BARS) * peaks.length));
                const v = Math.max(0.14, Math.min(0.95, Number(peaks[idx]) / 100));
                targetBars[i] = v;
                if (immediate) currentBars[i] = v;
            }
            refreshWorksWave();
        }

        function setTargetBarsFallback(seedStr, immediate) {
            let seed = 17;
            const s = String(seedStr || 'wave');
            for (let i = 0; i < s.length; i++) seed = (seed * 31 + s.charCodeAt(i)) % 9973;
            const p1 = 0.35 + (seed % 25) * 0.014;
            const p2 = 0.72 + ((seed >> 3) % 25) * 0.018;
            const phase = (seed % 100) * 0.06;
            for (let i = 0; i < NUM_BARS; i++) {
                const centerDist = Math.abs(i - NUM_BARS / 2) / (NUM_BARS / 2);
                const base = (1 - Math.pow(centerDist, 1.35)) * 0.72 + 0.18;
                const variation = Math.sin(i * p1 + phase) * 0.18 + Math.cos(i * p2 - phase) * 0.12;
                const v = Math.max(0.14, Math.min(0.95, base + variation));
                targetBars[i] = v;
                if (immediate) currentBars[i] = v;
            }
            refreshWorksWave();
        }

        function applyTrackWaveform(track, immediate) {
            if (!track) return;
            if (Array.isArray(track.peaks) && track.peaks.length >= 16) {
                setTargetBarsFromPeaks(track.peaks, immediate);
            } else if (decodedPeaksCache.has(track.src)) {
                setTargetBarsFromPeaks(decodedPeaksCache.get(track.src), immediate);
            } else {
                setTargetBarsFallback(track.id, immediate);
            }
        }

        // Для новых треков без заранее сохранённых peaks — извлекаем реальную форму волны при первом запуске
        async function extractPeaksLazily(track) {
            if (!track || (Array.isArray(track.peaks) && track.peaks.length >= 16)) return;
            if (decodedPeaksCache.has(track.src) || !worksAudioCtx) return;
            decodedPeaksCache.set(track.src, null);
            try {
                const res = await fetch(track.src);
                if (!res.ok) return;
                const arr = await res.arrayBuffer();
                const audioBuf = await worksAudioCtx.decodeAudioData(arr);
                const ch = audioBuf.getChannelData(0);
                const step = Math.max(1, Math.floor(ch.length / NUM_BARS));
                const raw = [];
                for (let b = 0; b < NUM_BARS; b++) {
                    let sum = 0;
                    const start = b * step;
                    const end = Math.min(ch.length, start + step);
                    for (let i = start; i < end; i += 4) sum += ch[i] * ch[i];
                    raw.push(Math.sqrt(sum / Math.max(1, (end - start) / 4)));
                }
                const max = Math.max(...raw, 0.001);
                const peaks = raw.map(v => Math.round(16 + Math.pow(v / max, 0.78) * 79));
                decodedPeaksCache.set(track.src, peaks);
                if (currentTrackId === track.id) setTargetBarsFromPeaks(peaks, false);
            } catch (_) {
                decodedPeaksCache.delete(track.src);
            }
        }

        function initWorksWebAudio() {
            if (worksAudioCtx) {
                if (worksAudioCtx.state === 'suspended') worksAudioCtx.resume().catch(() => {});
                return;
            }
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            try {
                worksAudioCtx = new AudioCtx();
                worksAnalyser = worksAudioCtx.createAnalyser();
                worksAnalyser.fftSize = 128;
                worksAnalyser.smoothingTimeConstant = 0.82;
                const src = worksAudioCtx.createMediaElementSource(worksAudio);
                src.connect(worksAnalyser);
                worksAnalyser.connect(worksAudioCtx.destination);
                worksDataArray = new Uint8Array(worksAnalyser.frequencyBinCount);
            } catch (_) {
                worksAnalyser = null;
            }
        }

        function updateMediaSession(track) {
            if (!track || !('mediaSession' in navigator)) return;
            try {
                navigator.mediaSession.metadata = new MediaMetadata({
                    title: track.title || 'WaveMusic Track',
                    artist: track.artist || 'WaveMusic Studio',
                    album: track.categoryLabel || 'WaveMusic Portfolio'
                });
                navigator.mediaSession.setActionHandler('play', () => playTrack(getCurrentTrack() || allTracks[0]));
                navigator.mediaSession.setActionHandler('pause', () => pauseWorks());
                navigator.mediaSession.setActionHandler('previoustrack', () => stepTrack(-1));
                navigator.mediaSession.setActionHandler('nexttrack', () => stepTrack(1));
            } catch (_) {}
        }

        function syncCounter() {
            if (!worksCounter) return;
            const list = getVisibleTracks();
            const idx = list.findIndex(t => t.id === currentTrackId);
            const total = list.length || allTracks.length;
            const shown = idx !== -1 ? idx + 1 : (total ? 1 : 0);
            worksCounter.textContent = `${pad2(shown)} / ${pad2(total)}`;
        }

        function updateTrackHeader(track) {
            if (!track) return;
            if (worksNowTitle) worksNowTitle.textContent = track.title || 'Без названия';
            if (worksNowMeta) {
                const parts = [track.artist || 'WaveMusic', track.categoryLabel, track.bpm].filter(Boolean);
                worksNowMeta.textContent = parts.join(' • ');
            }
            if (worksStateText) {
                worksStateText.textContent = (track.categoryLabel || 'STUDIO MASTER').toUpperCase();
            }
            if (worksTrackNote) {
                const fallbackNote = [
                    ...(Array.isArray(track.tags) ? track.tags : []),
                    track.bpm,
                    track.categoryLabel
                ].filter(Boolean).join(' • ');
                worksTrackNote.textContent = track.note || fallbackNote || 'Студийная работа WaveMusic';
            }
            if (worksDurTime && Number.isFinite(track.duration) && track.duration > 0) {
                worksDurTime.textContent = fmtTime(track.duration);
            }
            syncCounter();
        }

        function syncMuteUi() {
            const muted = worksAudio.muted || worksAudio.volume === 0;
            if (worksVolIconOn) worksVolIconOn.style.display = muted ? 'none' : 'block';
            if (worksVolIconOff) worksVolIconOff.style.display = muted ? 'block' : 'none';
        }

        const syncPlayIcons = () => {
            const isPlaying = !worksAudio.paused && !worksAudio.ended;
            if (worksPlayIcon) worksPlayIcon.style.display = isPlaying ? 'none' : 'block';
            if (worksPauseIcon) worksPauseIcon.style.display = isPlaying ? 'block' : 'none';
            if (worksDiscIcon) worksDiscIcon.classList.toggle('playing', isPlaying);
            worksListEl.querySelectorAll('.works-queue-item').forEach(row => {
                const match = row.dataset.trackId === currentTrackId;
                row.classList.toggle('active', match);
                row.classList.toggle('is-playing', match && isPlaying);
            });
            refreshWorksWave();
        };

        const syncProgressUi = () => {
            const cur = worksAudio.currentTime || 0;
            const dur = getEffectiveDuration();
            const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
            if (worksCurTime) worksCurTime.textContent = fmtTime(cur);
            if (worksDurTime && dur > 0) worksDurTime.textContent = fmtTime(dur);
            if (worksProgressFill) worksProgressFill.style.width = `${pct.toFixed(2)}%`;
            if (worksProgressHandle) worksProgressHandle.style.left = `${pct.toFixed(2)}%`;
            if (worksWaveWrap) {
                worksWaveWrap.setAttribute('aria-valuemax', String(Math.round(dur || 100)));
                worksWaveWrap.setAttribute('aria-valuenow', String(Math.round(cur)));
                worksWaveWrap.setAttribute('aria-valuetext', `${fmtTime(cur)} из ${fmtTime(dur)}`);
            }
        };

        function pauseWorks() {
            if (!worksAudio.paused) worksAudio.pause();
            syncPlayIcons();
        }
        window.__wavePauseWorks = pauseWorks;

        async function playTrack(track) {
            if (!track) return;
            if (worksStatus) worksStatus.textContent = '';

            if (window.__wavePauseShowcase) window.__wavePauseShowcase();
            const m1kOther = document.getElementById('m1k-global-audio');
            if (m1kOther && !m1kOther.paused) m1kOther.pause();

            initWorksWebAudio();

            const sameTrack = currentTrackId === track.id && worksAudio.getAttribute('src');
            if (sameTrack) {
                if (worksAudio.paused) {
                    try { await worksAudio.play(); } catch (_) {
                        if (worksStatus) worksStatus.textContent = 'Не удалось воспроизвести файл: ' + track.src;
                    }
                } else {
                    worksAudio.pause();
                }
                syncPlayIcons();
                return;
            }

            currentTrackId = track.id;
            updateTrackHeader(track);
            applyTrackWaveform(track, false);
            worksAudio.setAttribute('src', track.src);
            if (worksCurTime) worksCurTime.textContent = '0:00';
            if (worksDurTime) worksDurTime.textContent = track.duration ? fmtTime(track.duration) : '0:00';
            if (worksProgressFill) worksProgressFill.style.width = '0%';
            if (worksProgressHandle) worksProgressHandle.style.left = '0%';
            syncPlayIcons();
            updateMediaSession(track);
            extractPeaksLazily(track);

            try {
                await worksAudio.play();
            } catch (_) {
                if (worksStatus) worksStatus.textContent = `Файл не найден или недоступен: ${track.src}`;
            }
            syncPlayIcons();
        }

        function syncFilterVisibility() {
            const counts = new Map();
            allTracks.forEach(t => counts.set(t.category, (counts.get(t.category) || 0) + 1));
            worksFilterBtns.forEach(btn => {
                const key = btn.dataset.filter || 'all';
                if (key === 'all') {
                    btn.hidden = false;
                    return;
                }
                btn.hidden = !counts.get(key);
            });
        }

        function renderTracks() {
            const list = getVisibleTracks();
            worksListEl.replaceChildren();
            if (!list.length) {
                const empty = document.createElement('div');
                empty.className = 'works-empty';
                empty.textContent = 'В этой категории пока нет загруженных треков — добавьте файлы в audio/works/works.json.';
                worksListEl.appendChild(empty);
                syncCounter();
                return;
            }
            list.forEach((track, idx) => {
                const row = document.createElement('button');
                row.type = 'button';
                row.className = 'works-queue-item';
                row.dataset.trackId = track.id;

                const idxBox = document.createElement('span');
                idxBox.className = 'works-item-index';
                idxBox.innerHTML = `<span class="works-item-num">${pad2(idx + 1)}</span><svg class="works-item-play" viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg><span class="works-eq-bars" aria-hidden="true"><span></span><span></span><span></span></span>`;

                const main = document.createElement('span');
                main.className = 'works-item-main';
                const titleEl = document.createElement('span');
                titleEl.className = 'works-item-title';
                titleEl.textContent = track.title || 'Без названия';
                const subEl = document.createElement('span');
                subEl.className = 'works-item-sub';
                subEl.textContent = [track.artist || 'WaveMusic', track.categoryLabel].filter(Boolean).join(' • ');
                main.append(titleEl, subEl);

                const durEl = document.createElement('span');
                durEl.className = 'works-item-dur';
                durEl.textContent = Number.isFinite(track.duration) && track.duration > 0 ? fmtTime(track.duration) : '--:--';

                row.append(idxBox, main, durEl);
                row.addEventListener('click', () => playTrack(track));
                worksListEl.appendChild(row);
            });
            syncCounter();
            syncPlayIcons();
        }

        function stepTrack(delta) {
            const list = getVisibleTracks();
            if (!list.length) return;
            const idx = list.findIndex(t => t.id === currentTrackId);
            const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length;
            playTrack(list[nextIdx]);
        }

        worksPlayBtn.addEventListener('click', () => {
            if (!worksAudio.paused) {
                worksAudio.pause();
                syncPlayIcons();
                return;
            }
            const list = getVisibleTracks();
            const current = list.find(t => t.id === currentTrackId) || list[0] || allTracks[0];
            if (current) playTrack(current);
        });
        worksPrevBtn?.addEventListener('click', () => stepTrack(-1));
        worksNextBtn?.addEventListener('click', () => stepTrack(1));

        worksFilterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                activeFilter = btn.dataset.filter || 'all';
                worksFilterBtns.forEach(b => {
                    const active = b === btn;
                    b.classList.toggle('active', active);
                    b.setAttribute('aria-selected', String(active));
                });
                renderTracks();
            });
        });

        worksAudio.addEventListener('timeupdate', () => { syncProgressUi(); refreshWorksWave(); });
        worksAudio.addEventListener('loadedmetadata', () => {
            const tr = getCurrentTrack();
            if (tr && Number.isFinite(worksAudio.duration) && worksAudio.duration > 0) {
                tr.duration = worksAudio.duration;
                const rowDur = worksListEl.querySelector(`.works-queue-item[data-track-id="${CSS.escape(tr.id)}"] .works-item-dur`);
                if (rowDur) rowDur.textContent = fmtTime(worksAudio.duration);
                if (pendingSeekRatio !== null) {
                    worksAudio.currentTime = pendingSeekRatio * worksAudio.duration;
                    pendingSeekRatio = null;
                }
            }
            syncProgressUi();
            refreshWorksWave();
        });
        worksAudio.addEventListener('seeking', () => { syncProgressUi(); refreshWorksWave(); });
        worksAudio.addEventListener('seeked', () => { syncProgressUi(); refreshWorksWave(); });
        worksAudio.addEventListener('play', syncPlayIcons);
        worksAudio.addEventListener('pause', syncPlayIcons);
        worksAudio.addEventListener('ended', () => stepTrack(1));

        if (worksWaveWrap) {
            let scrubbingPointer = null;
            const seekToRatio = async (ratio) => {
                const clamped = Math.max(0, Math.min(1, ratio));
                if (!worksAudio.getAttribute('src')) {
                    const tr = getCurrentTrack() || allTracks[0];
                    if (tr) {
                        pendingSeekRatio = clamped;
                        await playTrack(tr);
                        if (pendingSeekRatio !== null && Number.isFinite(worksAudio.duration) && worksAudio.duration > 0) {
                            worksAudio.currentTime = pendingSeekRatio * worksAudio.duration;
                            pendingSeekRatio = null;
                            syncProgressUi();
                            refreshWorksWave();
                        }
                    }
                    return;
                }
                pendingSeekRatio = null;
                if (!Number.isFinite(worksAudio.duration) || worksAudio.duration <= 0) return;
                worksAudio.currentTime = clamped * worksAudio.duration;
                syncProgressUi();
                refreshWorksWave();
            };
            const updateHoverPreview = (clientX) => {
                const rect = worksWaveWrap.getBoundingClientRect();
                if (!rect.width) return;
                const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
                hoverRatio = ratio;
                const pct = ratio * 100;
                if (worksWaveCursor) worksWaveCursor.style.left = `${pct.toFixed(2)}%`;
                if (worksWaveTooltip) {
                    const dur = getEffectiveDuration();
                    worksWaveTooltip.textContent = fmtTime(ratio * dur);
                    const safeLeft = Math.max(24, Math.min(rect.width - 24, ratio * rect.width));
                    worksWaveTooltip.style.left = `${safeLeft.toFixed(1)}px`;
                }
                worksWaveWrap.classList.add('is-hovering');
                refreshWorksWave();
            };
            const scrubEvent = (e) => {
                const rect = worksWaveWrap.getBoundingClientRect();
                if (!rect.width) return;
                seekToRatio((e.clientX - rect.left) / rect.width);
            };
            worksWaveWrap.addEventListener('pointerenter', e => {
                if (e.pointerType === 'mouse') updateHoverPreview(e.clientX);
            });
            worksWaveWrap.addEventListener('pointermove', e => {
                if (e.pointerType === 'mouse') updateHoverPreview(e.clientX);
                if (e.pointerId === scrubbingPointer) scrubEvent(e);
            });
            worksWaveWrap.addEventListener('pointerleave', () => {
                hoverRatio = null;
                worksWaveWrap.classList.remove('is-hovering');
                refreshWorksWave();
            });
            worksWaveWrap.addEventListener('pointerdown', e => {
                if (!e.isPrimary || e.button !== 0) return;
                scrubbingPointer = e.pointerId;
                worksWaveWrap.setPointerCapture(e.pointerId);
                worksWaveWrap.focus({ preventScroll: true });
                worksWaveWrap.classList.add('is-scrubbing');
                scrubEvent(e);
            });
            const finishScrub = (e) => {
                if (e.pointerId !== scrubbingPointer) return;
                if (e.type === 'pointerup') scrubEvent(e);
                scrubbingPointer = null;
                worksWaveWrap.classList.remove('is-scrubbing');
                if (worksWaveWrap.hasPointerCapture(e.pointerId)) worksWaveWrap.releasePointerCapture(e.pointerId);
            };
            for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
                worksWaveWrap.addEventListener(ev, finishScrub);
            }
            worksWaveWrap.addEventListener('keydown', e => {
                if (!Number.isFinite(worksAudio.duration) || worksAudio.duration <= 0) return;
                const cur = worksAudio.currentTime || 0;
                const targets = {
                    ArrowLeft: cur - 2, ArrowDown: cur - 2,
                    ArrowRight: cur + 2, ArrowUp: cur + 2,
                    Home: 0, End: worksAudio.duration
                };
                if (!(e.key in targets)) return;
                e.preventDefault();
                worksAudio.currentTime = Math.max(0, Math.min(worksAudio.duration, targets[e.key]));
                syncProgressUi();
                refreshWorksWave();
            });
        }

        worksVolSlider?.addEventListener('input', e => {
            const v = Math.max(0, Math.min(1, Number(e.target.value) || 0));
            worksAudio.muted = false;
            worksAudio.volume = v;
            if (v > 0) lastNonZeroVolume = v;
            worksVolSlider.setAttribute('aria-valuetext', `${Math.round(v * 100)}%`);
            syncMuteUi();
        });

        worksMuteBtn?.addEventListener('click', () => {
            if (worksAudio.muted || worksAudio.volume === 0) {
                worksAudio.muted = false;
                worksAudio.volume = lastNonZeroVolume || 0.85;
                if (worksVolSlider) worksVolSlider.value = String(worksAudio.volume);
            } else {
                worksAudio.muted = true;
                if (worksVolSlider) worksVolSlider.value = '0';
            }
            syncMuteUi();
        });

        // Живой визуализатор реальной формы волны с плавным морфингом при смене трека
        if (worksWaveCanvas) {
            const ctx = worksWaveCanvas.getContext('2d');
            function resizeWorksCanvas() {
                const dpr = Math.min(2, window.devicePixelRatio || 1);
                worksWaveCanvas.width = Math.max(1, worksWaveCanvas.parentElement.clientWidth * dpr);
                worksWaveCanvas.height = Math.max(1, worksWaveCanvas.parentElement.clientHeight * dpr);
            }
            resizeWorksCanvas();
            window.addEventListener('resize', () => { resizeWorksCanvas(); refreshWorksWave(); });

            let waveFrame = null;
            let waveVisible = false;
            refreshWorksWave = function () {
                if (waveFrame !== null) cancelAnimationFrame(waveFrame);
                waveFrame = null;
                if (waveVisible && !document.hidden) drawWorksWave();
            };

            function drawWorksWave() {
                waveFrame = null;
                const w = worksWaveCanvas.width;
                const h = worksWaveCanvas.height;
                ctx.clearRect(0, 0, w, h);

                const barWidth = (w / NUM_BARS) * 0.64;
                const gap = (w / NUM_BARS) * 0.36;
                const dur = getEffectiveDuration();
                const progress = dur > 0 ? Math.min(1, (worksAudio.currentTime || 0) / dur) : 0;
                const playing = !worksAudio.paused && !worksAudio.ended;

                let stillMorphing = false;
                for (let i = 0; i < NUM_BARS; i++) {
                    const diff = targetBars[i] - currentBars[i];
                    if (Math.abs(diff) > 0.004) {
                        currentBars[i] += diff * 0.18;
                        stillMorphing = true;
                    } else {
                        currentBars[i] = targetBars[i];
                    }
                }

                let hasRealData = false;
                if (worksAnalyser && playing && worksDataArray) {
                    worksAnalyser.getByteFrequencyData(worksDataArray);
                    hasRealData = true;
                }

                for (let i = 0; i < NUM_BARS; i++) {
                    const x = i * (barWidth + gap) + gap / 2;
                    let barH = currentBars[i] * (h * 0.78);

                    if (playing) {
                        if (hasRealData) {
                            const freqVal = worksDataArray[i] / 255.0;
                            const reactiveH = (currentBars[i] * 0.58 + freqVal * 0.52) * (h * 0.86);
                            barH = Math.max(5, Math.min(h * 0.94, reactiveH));
                        } else {
                            const pulse = Math.sin((Date.now() / 110) + i * 0.32) * 5;
                            barH = Math.max(5, currentBars[i] * (h * 0.78) + pulse);
                        }
                    }

                    const y = (h - barH) / 2;
                    const pos = i / NUM_BARS;
                    const isPassed = pos <= progress && (progress > 0 || i === 0);
                    const isHoverPreview = hoverRatio !== null && pos <= hoverRatio && !isPassed;

                    if (isPassed) {
                        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
                        grad.addColorStop(0, '#e0aaff');
                        grad.addColorStop(0.5, '#c77dff');
                        grad.addColorStop(1, '#7b2cbf');
                        ctx.fillStyle = grad;
                        ctx.shadowColor = '#c77dff';
                        ctx.shadowBlur = playing ? 14 : 6;
                    } else if (isHoverPreview) {
                        ctx.fillStyle = 'rgba(199, 125, 255, 0.34)';
                        ctx.shadowBlur = 0;
                    } else {
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
                        ctx.shadowBlur = 0;
                    }

                    ctx.beginPath();
                    const radius = Math.min(barWidth / 2, 3);
                    if (ctx.roundRect) {
                        ctx.roundRect(x, y, barWidth, barH, radius);
                    } else {
                        ctx.rect(x, y, barWidth, barH);
                    }
                    ctx.fill();
                }

                if ((playing || stillMorphing) && waveVisible && !document.hidden) {
                    waveFrame = requestAnimationFrame(drawWorksWave);
                }
            }

            const worksSection = document.getElementById('works');
            if ('IntersectionObserver' in window && worksSection) {
                new IntersectionObserver(entries => {
                    waveVisible = entries[0].isIntersecting;
                    if (waveVisible) resizeWorksCanvas();
                    refreshWorksWave();
                }).observe(worksSection);
            } else {
                waveVisible = true;
                refreshWorksWave();
            }
            document.addEventListener('visibilitychange', refreshWorksWave);
        }

        function hydrateWorks(list) {
            allTracks = Array.isArray(list) && list.length ? list : FALLBACK_WORKS;
            syncFilterVisibility();
            if (allTracks[0]) {
                currentTrackId = allTracks[0].id;
                updateTrackHeader(allTracks[0]);
                applyTrackWaveform(allTracks[0], true);
            }
            renderTracks();
        }

        fetch('audio/works/works.json', { cache: 'no-cache' })
            .then(r => (r.ok ? r.json() : FALLBACK_WORKS))
            .then(hydrateWorks)
            .catch(() => hydrateWorks(FALLBACK_WORKS));
    }
});
