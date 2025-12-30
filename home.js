// Professional Home page JavaScript with mobile navbar fix

document.addEventListener('DOMContentLoaded', function() {
    // Fix mobile navbar auto-collapse issue
    const navbarToggler = document.querySelector('.navbar-toggler');
    const navbarCollapse = document.querySelector('.navbar-collapse');
    
    // Ensure proper mobile navbar behavior
    if (navbarToggler && navbarCollapse) {
        // Override any conflicting animations on mobile
        if (window.innerWidth <= 768) {
            navbarCollapse.style.transition = 'none';
        }
        
        // Add click handler to prevent issues
        navbarToggler.addEventListener('click', function(e) {
            e.stopPropagation();
            // Let Bootstrap handle the toggle naturally
        });
        
        // Prevent navbar from closing unexpectedly
        navbarCollapse.addEventListener('click', function(e) {
            e.stopPropagation();
        });
        
        // Close navbar when clicking menu items on mobile
        const navLinks = document.querySelectorAll('.navbar-nav .nav-link');
        navLinks.forEach(link => {
            link.addEventListener('click', function() {
                if (window.innerWidth <= 768) {
                    const bsCollapse = new bootstrap.Collapse(navbarCollapse, {
                        toggle: false
                    });
                    bsCollapse.hide();
                }
            });
        });
    }

    // Professional button interaction without loading effects
    function addProfessionalHover(button) {
        if (window.innerWidth > 768) { // Only on desktop
            button.addEventListener('mouseenter', function() {
                this.style.transform = 'translateY(-2px)';
            });
            
            button.addEventListener('mouseleave', function() {
                this.style.transform = 'translateY(0)';
            });
        }
    }

    // Resume Analyzer button
    const resumeBtn = document.getElementById('resumeBtn');
    resumeBtn.onclick = function() {
        window.location.href = 'resume.html';
    };
    addProfessionalHover(resumeBtn);

    // AI Assistant button
    const assistantBtn = document.getElementById('assistantBtn');
    assistantBtn.onclick = function() {
        window.location.href = 'assistant.html';
    };
    addProfessionalHover(assistantBtn);

    // Test Generator button
    const testBtn = document.getElementById('testBtn');
    testBtn.onclick = function() {
        window.location.href = 'test.html';
    };
    addProfessionalHover(testBtn);

    // AI Interviewer button
    const interviewBtn = document.getElementById('interviewBtn');
    interviewBtn.onclick = function() {
        window.location.href = 'interview.html';
    };
    addProfessionalHover(interviewBtn);

    // Events Manager button
    const eventsBtn = document.getElementById('eventsBtn');
    eventsBtn.onclick = function() {
        window.location.href = 'events.html';
    };
    addProfessionalHover(eventsBtn);

    // Lost & Found button
    const lostfoundBtn = document.getElementById('lostfoundBtn');
    lostfoundBtn.onclick = function() {
        window.location.href = 'lostfound.html';
    };
    addProfessionalHover(lostfoundBtn);

    // Subtle card animations on scroll (disabled on mobile to prevent conflicts)
    const isMobile = window.innerWidth <= 768;
    
    if (!isMobile) {
        const observerOptions = {
            threshold: 0.1,
            rootMargin: '0px 0px -30px 0px'
        };

        const observer = new IntersectionObserver(function(entries) {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.style.opacity = '1';
                    entry.target.style.transform = 'translateY(0)';
                }
            });
        }, observerOptions);

        // Initialize subtle card animations only on desktop
        const cards = document.querySelectorAll('.feature-card');
        cards.forEach((card, index) => {
            card.style.opacity = '0';
            card.style.transform = 'translateY(20px)';
            card.style.transition = `opacity 0.6s ease ${index * 0.1}s, transform 0.6s ease ${index * 0.1}s`;
            observer.observe(card);
        });
    } else {
        // On mobile, show cards immediately without animation
        const cards = document.querySelectorAll('.feature-card');
        cards.forEach(card => {
            card.style.opacity = '1';
            card.style.transform = 'translateY(0)';
        });
    }

    // Professional typing effect for subtitle (slower and more professional)
    const subtitle = document.querySelector('.home-hero p');
    if (subtitle) {
        const text = subtitle.textContent;
        subtitle.textContent = '';
        let i = 0;
        function typeWriter() {
            if (i < text.length) {
                subtitle.textContent += text.charAt(i);
                i++;
                setTimeout(typeWriter, 30); // Slower typing speed
            }
        }
        setTimeout(typeWriter, 800); // Delayed start
    }
});
