class InputManager {
    constructor() {
        // Keyboard state
        this.keys = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            jump: false,
            sprint: false,
            action: false, // F key
            lights: false,  // L key
            camera: false,  // C key
            horn: false,    // V key
            respawn: false  // R key
        };

        // Joystick state (for mobile)
        this.joystick = {
            active: false,
            x: 0,
            y: 0
        };

        this.isTouchDevice = false;

        this.initKeyboard();
        this.initTouchControls();
    }

    initKeyboard() {
        const keyMap = {
            'KeyW': 'forward',
            'ArrowUp': 'forward',
            'KeyS': 'backward',
            'ArrowDown': 'backward',
            'KeyA': 'left',
            'ArrowLeft': 'left',
            'KeyD': 'right',
            'ArrowRight': 'right',
            'Space': 'jump',
            'ShiftLeft': 'sprint',
            'ShiftRight': 'sprint',
            'KeyF': 'action',
            'KeyL': 'lights',
            'KeyC': 'camera',
            'KeyV': 'horn',
            'KeyR': 'respawn'
        };

        window.addEventListener('keydown', (e) => {
            const action = keyMap[e.code];
            if (action) {
                // For toggle actions, we only want triggers (one keydown)
                if (action === 'action' || action === 'lights' || action === 'camera' || action === 'horn' || action === 'respawn') {
                    // Check if it's the first press
                    if (!this.keys[action]) {
                        this.keys[action] = true;
                        // Fire a custom event for one-shot actions
                        window.dispatchEvent(new CustomEvent('action-' + action));
                    }
                } else {
                    this.keys[action] = true;
                }
            }
        });

        window.addEventListener('keyup', (e) => {
            const action = keyMap[e.code];
            if (action) {
                this.keys[action] = false;
            }
        });
    }

    initTouchControls() {
        // Detect if touch is available
        const checkTouch = () => {
            this.isTouchDevice = true;
            document.getElementById('mobile-controls-walk').classList.add('active');
            window.removeEventListener('touchstart', checkTouch);
        };
        window.addEventListener('touchstart', checkTouch);

        // Joystick Setup
        const joystickZone = document.getElementById('joystick-zone');
        const joystickBase = document.getElementById('joystick-base');
        const joystickKnob = document.getElementById('joystick-knob');

        if (!joystickZone) return;

        let baseRect = null;
        let baseCenter = { x: 0, y: 0 };
        const maxRadius = 50; // Max movement radius of knob in pixels

        const handleJoystickStart = (e) => {
            e.preventDefault();
            this.joystick.active = true;
            baseRect = joystickBase.getBoundingClientRect();
            baseCenter = {
                x: baseRect.left + baseRect.width / 2,
                y: baseRect.top + baseRect.height / 2
            };
            handleJoystickMove(e);
        };

        const handleJoystickMove = (e) => {
            if (!this.joystick.active) return;
            e.preventDefault();
            const touch = e.touches[0];
            
            let dx = touch.clientX - baseCenter.x;
            let dy = touch.clientY - baseCenter.y;
            
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance > maxRadius) {
                dx = (dx / distance) * maxRadius;
                dy = (dy / distance) * maxRadius;
            }

            joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;

            // Normalize values between -1 and 1
            this.joystick.x = dx / maxRadius;
            this.joystick.y = dy / maxRadius;

            // Map joystick to digital WASD representation
            this.keys.forward = this.joystick.y < -0.3;
            this.keys.backward = this.joystick.y > 0.3;
            this.keys.left = this.joystick.x < -0.3;
            this.keys.right = this.joystick.x > 0.3;
            this.keys.sprint = distance > maxRadius * 0.8; // Sprint if pushed far
        };

        const handleJoystickEnd = (e) => {
            this.joystick.active = false;
            this.joystick.x = 0;
            this.joystick.y = 0;
            joystickKnob.style.transform = 'translate(0px, 0px)';
            this.keys.forward = false;
            this.keys.backward = false;
            this.keys.left = false;
            this.keys.right = false;
            this.keys.sprint = false;
        };

        joystickZone.addEventListener('touchstart', handleJoystickStart, { passive: false });
        window.addEventListener('touchmove', handleJoystickMove, { passive: false });
        window.addEventListener('touchend', handleJoystickEnd);

        // Bind walk touch buttons
        this.bindTouchButton('mobile-btn-jump', 'jump');
        this.bindTouchButton('mobile-btn-run', 'sprint');
        
        // Custom events for single-click mobile actions
        const mobileEnter = document.getElementById('mobile-btn-enter');
        if (mobileEnter) {
            mobileEnter.addEventListener('touchstart', (e) => {
                e.preventDefault();
                window.dispatchEvent(new CustomEvent('action-action'));
            });
        }

        // Bind drive touch buttons
        this.bindTouchButton('mobile-btn-left', 'left');
        this.bindTouchButton('mobile-btn-right', 'right');
        this.bindTouchButton('mobile-btn-forward', 'forward');
        this.bindTouchButton('mobile-btn-reverse', 'backward');
        this.bindTouchButton('mobile-btn-brake', 'jump'); // Handbrake maps to jump/space

        const mobileExit = document.getElementById('mobile-btn-exit');
        if (mobileExit) {
            mobileExit.addEventListener('touchstart', (e) => {
                e.preventDefault();
                window.dispatchEvent(new CustomEvent('action-action'));
            });
        }

        const mobileLights = document.getElementById('mobile-btn-lights');
        if (mobileLights) {
            mobileLights.addEventListener('touchstart', (e) => {
                e.preventDefault();
                window.dispatchEvent(new CustomEvent('action-lights'));
            });
        }
    }

    bindTouchButton(id, keyName) {
        const btn = document.getElementById(id);
        if (!btn) return;

        btn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.keys[keyName] = true;
        });

        btn.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.keys[keyName] = false;
        });
    }

    // Call this at the end of each frame to reset single-press keys if they weren't caught by keydown
    update() {
        // Reset one-shot action indicators after they are read in the frame loop
        // We only reset them if they were set. (In game loop, we check keys.action, etc.)
    }

    resetActionKeys() {
        this.keys.action = false;
        this.keys.lights = false;
        this.keys.camera = false;
        this.keys.horn = false;
        this.keys.respawn = false;
    }
}
