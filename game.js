// game.js
// Main Game Engine: loops, cameras, lighting, day/night cycles, weather, minimap, UI bindings and save states.

class GameEngine {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.clock = new THREE.Clock();
        
        // Settings
        this.lodDistance = 350;
        this.shadowQuality = 'high';
        this.trafficEnabled = true;

        // Camera States
        this.cameraMode = 'follow'; // 'follow', 'cockpit', 'orbit'
        this.cameraYaw = 0;
        this.cameraPitch = 0.3; // radians looking down
        this.cameraDistance = 5.0; // third-person follow distance

        // Players & Vehicles
        this.player = null;
        this.currentVehicle = null;
        this.isDriving = false;
        this.vehiclesList = [];
        this.npcTrafficList = [];
        this.npcPedestrians = [];

        // Environmental variables
        this.timeOfDay = 12.0; // 0-24 slider
        this.weather = 'sunny';
        this.waterLevel = -10;

        // Weather particles
        this.weatherParticles = null;
        this.weatherGeo = null;

        // FPS tracker
        this.frameCount = 0;
        this.lastFpsUpdate = 0;

        // OrbitControls for inspect mode
        this.orbitControls = null;

        this.initGraphics();
        this.initInput();
        this.initWorld();
        this.initWeatherParticles();
        this.bindUI();

        // Listen for actions from inputManager
        window.addEventListener('action-action', () => this.handleVehicleInteraction());
        window.addEventListener('action-lights', () => this.handleHeadlightsToggle());
        window.addEventListener('action-camera', () => this.toggleCameraMode());
        window.addEventListener('action-horn', () => this.playHornEffect());
        window.addEventListener('action-respawn', () => this.respawnActiveCar());

        // Make globally readable
        window.gameEngine = this;

        // Start render loop
        this.clock.getDelta(); // reset clock
        this.animate();
    }

    initGraphics() {
        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xa0c0e0);
        this.scene.fog = new THREE.FogExp2(0xa0c0e0, 0.002);

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputEncoding = THREE.sRGBEncoding;

        // Camera
        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 5, 10);

        // OrbitControls (Disabled during play, enabled in Orbit Mode)
        this.orbitControls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.orbitControls.enableDamping = true;
        this.orbitControls.dampingFactor = 0.05;
        this.orbitControls.enabled = false;

        // Lights
        this.ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(this.ambientLight);

        this.sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
        this.sunLight.position.set(100, 150, 50);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 1024;
        this.sunLight.shadow.mapSize.height = 1024;
        this.sunLight.shadow.camera.near = 0.5;
        this.sunLight.shadow.camera.far = 500;
        
        // Orthographic light shadow frustum size (covers player zone)
        const d = 120;
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.sunLight.shadow.bias = -0.0005;

        this.scene.add(this.sunLight);

        // Resize callback
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        // Mouse look support (right click drag to rotate camera angle in follow mode)
        this.isPointerLocked = false;
        let isDraggingMouse = false;
        
        window.addEventListener('mousedown', (e) => {
            if (e.button === 2) isDraggingMouse = true; // right click drag
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 2) isDraggingMouse = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (isDraggingMouse || this.cameraMode === 'cockpit') {
                this.cameraYaw -= e.movementX * 0.003;
                this.cameraPitch = Math.max(-0.4, Math.min(1.2, this.cameraPitch + e.movementY * 0.003));
            }
        });

        // Prevent context menu
        window.addEventListener('contextmenu', e => e.preventDefault());
    }

    initInput() {
        this.inputManager = new InputManager();
    }

    initWorld() {
        this.worldManager = new WorldManager(this.scene);
    }

    initWeatherParticles() {
        // Construct weather particle buffer
        const count = 1500;
        this.weatherGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        const velocities = [];

        for (let i = 0; i < count; i++) {
            // Distribute points in box around origin
            positions[i*3] = (Math.random() - 0.5) * 80;
            positions[i*3+1] = Math.random() * 50;
            positions[i*3+2] = (Math.random() - 0.5) * 80;

            velocities.push({
                y: -10 - Math.random() * 10,
                x: (Math.random() - 0.5) * 2,
                z: (Math.random() - 0.5) * 2
            });
        }

        this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        this.weatherVelocities = velocities;

        const pMat = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.2,
            transparent: true,
            opacity: 0,
            sizeAttenuation: true
        });

        this.weatherParticles = new THREE.Points(this.weatherGeo, pMat);
        this.scene.add(this.weatherParticles);
    }

    spawnDriftParticles(carPos, carHeading) {
        // Spawn quick smoke behind rear wheels
        const smokeCount = 2;
        const mat = new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.4 });
        
        for (let i = 0; i < smokeCount; i++) {
            const smoke = new THREE.Mesh(new THREE.SphereGeometry(0.2, 5, 5), mat);
            // offset slightly to rear
            smoke.position.set(
                carPos.x - Math.sin(carHeading) * 1.8 + (Math.random() - 0.5) * 0.8,
                carPos.y + 0.15,
                carPos.z - Math.cos(carHeading) * 1.8 + (Math.random() - 0.5) * 0.8
            );
            smoke.userData = {
                vy: 0.5 + Math.random() * 1,
                vx: (Math.random() - 0.5) * 0.5,
                life: 0.6,
                decay: 1.2
            };
            this.scene.add(smoke);
            
            // Add to a quick particles list
            if (!this.quickParticles) this.quickParticles = [];
            this.quickParticles.push(smoke);
        }
    }

    updateQuickParticles(dt) {
        if (!this.quickParticles) return;
        for (let i = this.quickParticles.length - 1; i >= 0; i--) {
            const p = this.quickParticles[i];
            const u = p.userData;
            p.position.y += u.vy * dt;
            p.position.x += u.vx * dt;
            u.life -= u.decay * dt;
            p.material.opacity = u.life;
            p.scale.addScalar(dt * 1.5);
            if (u.life <= 0) {
                this.scene.remove(p);
                p.geometry.dispose();
                p.material.dispose();
                this.quickParticles.splice(i, 1);
            }
        }
    }

    bindUI() {
        // Setup Enter World Screen Trigger
        const enterBtn = document.getElementById('start-game-btn');
        const setupScreen = document.getElementById('setup-screen');
        const gameHud = document.getElementById('game-hud');

        // Character gender toggle
        let selectedGender = 'male';
        const mBtn = document.getElementById('char-male');
        const fBtn = document.getElementById('char-female');
        mBtn.addEventListener('click', () => {
            selectedGender = 'male';
            mBtn.classList.add('active');
            fBtn.classList.remove('active');
        });
        fBtn.addEventListener('click', () => {
            selectedGender = 'female';
            fBtn.classList.add('active');
            mBtn.classList.remove('active');
        });

        // Color swatches (Character Clothing)
        let clothingColor = '#ff3838';
        document.querySelectorAll('#clothing-colors .color-swatch').forEach(sw => {
            sw.addEventListener('click', (e) => {
                document.querySelectorAll('#clothing-colors .color-swatch').forEach(s => s.classList.remove('active'));
                sw.classList.add('active');
                clothingColor = sw.dataset.color;
            });
        });

        // Color swatches (Character Hair)
        let hairColor = '#2c3e50';
        document.querySelectorAll('#hair-colors .color-swatch').forEach(sw => {
            sw.addEventListener('click', () => {
                document.querySelectorAll('#hair-colors .color-swatch').forEach(s => s.classList.remove('active'));
                sw.classList.add('active');
                hairColor = sw.dataset.color;
            });
        });

        // Color swatches (Character Skin)
        let skinColor = '#ffdbac';
        document.querySelectorAll('#skin-tones .color-swatch').forEach(sw => {
            sw.addEventListener('click', () => {
                document.querySelectorAll('#skin-tones .color-swatch').forEach(s => s.classList.remove('active'));
                sw.classList.add('active');
                skinColor = sw.dataset.color;
            });
        });

        enterBtn.addEventListener('click', () => {
            // Instantiate Character
            this.player = new Character(selectedGender, skinColor, hairColor, clothingColor);
            this.player.position.set(-150, 0.5, 90); // Spawn in city center plaza
            this.scene.add(this.player.mesh);

            // Hide Setup Screen and show HUD
            setupScreen.classList.remove('active');
            gameHud.style.pointerEvents = 'auto';

            // Spawn initial sports car nearby
            this.spawnVehicle('sportscar', '#e74c3c');

            // Generate AI Traffic and Pedestrian Simulation NPCs
            this.spawnSimulationNPCs();
        });

        // Garage Panel vehicle spawning
        document.querySelectorAll('.spawn-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.vehicle;
                const activeColorSwatch = document.querySelector('#vehicle-colors .color-swatch.active');
                const col = activeColorSwatch ? activeColorSwatch.dataset.color : '#e74c3c';
                this.spawnVehicle(type, col);
            });
        });

        // Color swatches (Vehicle Paint)
        document.querySelectorAll('#vehicle-colors .color-swatch').forEach(sw => {
            sw.addEventListener('click', () => {
                document.querySelectorAll('#vehicle-colors .color-swatch').forEach(s => s.classList.remove('active'));
                sw.classList.add('active');
                const col = sw.dataset.color;
                if (this.currentVehicle && this.isDriving) {
                    this.currentVehicle.updatePaintColor(col);
                }
            });
        });

        // Time slider
        const tSlider = document.getElementById('time-slider');
        const hudTime = document.getElementById('hud-time');
        const timeIcon = document.getElementById('time-icon');
        tSlider.addEventListener('input', (e) => {
            this.timeOfDay = parseFloat(e.target.value);
            // Format 24H clock
            const h = Math.floor(this.timeOfDay);
            const m = Math.floor((this.timeOfDay - h) * 60);
            hudTime.textContent = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

            // update clock icon glow class
            if (this.timeOfDay > 18.0 || this.timeOfDay < 6.0) {
                timeIcon.className = 'fa-solid fa-moon';
                timeIcon.style.color = '#7f00ff';
            } else {
                timeIcon.className = 'fa-regular fa-clock';
                timeIcon.style.color = '#00f2fe';
            }
        });

        // Weather buttons
        document.querySelectorAll('.weather-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.weather-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.setWeather(btn.dataset.weather);
            });
        });

        // LOD range slider
        const lodSlider = document.getElementById('lod-slider');
        const lodVal = document.getElementById('lod-val');
        lodSlider.addEventListener('input', (e) => {
            this.lodDistance = parseInt(e.target.value);
            lodVal.textContent = `${this.lodDistance}m`;
        });

        // Shadow Quality selector
        const shadowSel = document.getElementById('shadow-quality');
        shadowSel.addEventListener('change', (e) => {
            this.shadowQuality = e.target.value;
            this.updateShadowQuality();
        });

        // Steering Sensitivity range input
        this.steeringSensitivity = 1.0;
        const steerSensSlider = document.getElementById('steering-sensitivity');
        const steerSensVal = document.getElementById('steer-sens-val');
        steerSensSlider.addEventListener('input', (e) => {
            this.steeringSensitivity = parseFloat(e.target.value);
            steerSensVal.textContent = `${this.steeringSensitivity.toFixed(1)}x`;
        });

        // Traffic Simulator toggle
        const trafficTog = document.getElementById('traffic-toggle');
        trafficTog.addEventListener('change', (e) => {
            this.trafficEnabled = e.target.checked;
            this.toggleTrafficSimulation();
        });

        // Save / Load position state
        document.getElementById('save-btn').addEventListener('click', () => this.saveGameState());
        document.getElementById('load-btn').addEventListener('click', () => this.loadGameState());
    }

    spawnVehicle(type, color) {
        // Remove current vehicle if spawned previously
        if (this.currentVehicle) {
            // Find in list
            const index = this.vehiclesList.indexOf(this.currentVehicle);
            if (index > -1) this.vehiclesList.splice(index, 1);
            
            this.scene.remove(this.currentVehicle.mesh);
            this.currentVehicle = null;
        }

        // Spawn vehicle at player position
        const car = new Vehicle(type, color);
        
        let spawnPos = new THREE.Vector3();
        if (this.player) {
            spawnPos.copy(this.player.position);
            // Offset vehicle forward slightly so it doesn't drop directly on top of character
            spawnPos.x += Math.sin(this.player.rotation) * 3;
            spawnPos.z += Math.cos(this.player.rotation) * 3;
        } else {
            spawnPos.set(-150, 0.5, 96); // default spawn city
        }

        car.position.copy(spawnPos);
        car.mesh.position.copy(spawnPos);
        car.rotation = this.player ? this.player.rotation : 0;
        
        this.scene.add(car.mesh);
        this.currentVehicle = car;
        this.vehiclesList.push(car);
    }

    spawnSimulationNPCs() {
        // Build road-aligned traffic loops
        // Loop 1: City block perimeter (Avenues 1 & 2)
        const cityLoop = [
            new THREE.Vector3(-150, 0.5, -90),
            new THREE.Vector3(-150, 0.5, 90),
            new THREE.Vector3(-260, 0.5, 90),
            new THREE.Vector3(-260, 0.5, -90)
        ];

        // Loop 2: The Grand Highway Loop (crosses bridge, goes to Pyramids, forests, and back)
        const grandHighwayLoop = [
            new THREE.Vector3(-150, 0.5, 90),   // City Avenue 1
            new THREE.Vector3(-150, 0.5, 320),  // Plaza corner
            new THREE.Vector3(0, 0.5, 320),     // South Ramp start
            new THREE.Vector3(0, 15.0, 245),    // Bridge deck snap (South)
            new THREE.Vector3(0, 15.0, -245),   // Bridge deck snap (North)
            new THREE.Vector3(0, 0.5, -320),    // North Ramp end
            new THREE.Vector3(220, 0.5, -320),  // Forest Road A corner
            new THREE.Vector3(220, 0.5, -200),  // Pyramid loop corner
            new THREE.Vector3(120, 0.5, -200),  // Forest Road C corner
            new THREE.Vector3(-260, 0.5, -200), // City Avenue 2 corner
            new THREE.Vector3(-260, 0.5, 90),   // Avenue 2 downtown
            new THREE.Vector3(-150, 0.5, 90)    // return closure
        ];

        // Spawn 3 traffic cars on the actual roads
        const car1 = new NPCTrafficCar(cityLoop, 8, '#3498db');
        const car2 = new NPCTrafficCar(grandHighwayLoop, 14, '#f1c40f');
        const car3 = new NPCTrafficCar(grandHighwayLoop, 10, '#e74c3c');
        car3.pathIndex = 4; // start offset halfway along highway

        this.scene.add(car1.mesh, car2.mesh, car3.mesh);
        this.npcTrafficList.push(car1, car2, car3);

        // Spawn 5 wandering pedestrians
        for (let i = 0; i < 6; i++) {
            // City center plaza grid walks
            const pedPath = [
                new THREE.Vector3(-150 + (Math.random() - 0.5) * 30, 0.5, 80 + (Math.random() - 0.5) * 30),
                new THREE.Vector3(-150 + (Math.random() - 0.5) * 30, 0.5, 80 + (Math.random() - 0.5) * 30),
                new THREE.Vector3(-150 + (Math.random() - 0.5) * 30, 0.5, 80 + (Math.random() - 0.5) * 30)
            ];
            const ped = new NPCPedestrian(pedPath, 1.5 + Math.random() * 0.8, '#9b59b6');
            this.scene.add(ped.mesh);
            this.npcPedestrians.push(ped);
        }
    }

    toggleTrafficSimulation() {
        this.npcTrafficList.forEach(car => {
            car.mesh.visible = this.trafficEnabled;
        });
        this.npcPedestrians.forEach(ped => {
            ped.mesh.visible = this.trafficEnabled;
        });
    }

    setWeather(type) {
        this.weather = type;
        
        let skyColor = 0xa0c0e0;
        let fogDensity = 0.002;
        let particleOpacity = 0.0;
        let isSnowing = false;

        switch (type) {
            case 'sunny':
                skyColor = 0xa0c0e0;
                fogDensity = 0.0015;
                break;
            case 'rainy':
                skyColor = 0x485e74;
                fogDensity = 0.008;
                particleOpacity = 0.65;
                this.weatherParticles.material.color.setHex(0xbcd2ee);
                this.weatherParticles.material.size = 0.15;
                break;
            case 'snowy':
                skyColor = 0xbdc3c7;
                fogDensity = 0.009;
                particleOpacity = 0.85;
                isSnowing = true;
                this.weatherParticles.material.color.setHex(0xffffff);
                this.weatherParticles.material.size = 0.35;
                break;
            case 'foggy':
                skyColor = 0x7f8c8d;
                fogDensity = 0.024; // dense fog
                break;
            case 'stormy':
                skyColor = 0x1a252f;
                fogDensity = 0.012;
                particleOpacity = 0.85;
                this.weatherParticles.material.color.setHex(0xa3c1ad);
                this.weatherParticles.material.size = 0.2;
                break;
        }

        // Lerp Sky color background & Fog parameters in update loops
        this.targetSkyColor = new THREE.Color(skyColor);
        this.targetFogDensity = fogDensity;
        this.weatherParticles.material.opacity = particleOpacity;
        this.isSnowing = isSnowing;
    }

    updateShadowQuality() {
        if (this.shadowQuality === 'high') {
            this.renderer.shadowMap.enabled = true;
            this.sunLight.castShadow = true;
            this.sunLight.shadow.mapSize.width = 1024;
            this.sunLight.shadow.mapSize.height = 1024;
        } else if (this.shadowQuality === 'medium') {
            this.renderer.shadowMap.enabled = true;
            this.sunLight.castShadow = true;
            this.sunLight.shadow.mapSize.width = 512;
            this.sunLight.shadow.mapSize.height = 512;
        } else {
            this.renderer.shadowMap.enabled = false;
            this.sunLight.castShadow = false;
        }
        // Force rebuild shadows
        this.sunLight.shadow.map = null;
    }

    handleVehicleInteraction() {
        if (!this.player || !this.currentVehicle) return;

        if (this.isDriving) {
            // Exit Vehicle
            this.isDriving = false;
            
            // Spawn character standing right outside vehicle side door
            const sideOffset = new THREE.Vector3(-Math.cos(this.currentVehicle.rotation) * 1.5, 0.5, Math.sin(this.currentVehicle.rotation) * 1.5);
            this.player.position.copy(this.currentVehicle.position).add(sideOffset);
            this.player.position.y = this.worldManager.getTerrainHeight(this.player.position.x, this.player.position.z);
            this.player.velocity.set(0, 0, 0);
            this.player.speed = 0;
            this.player.mesh.visible = true;

            // Reset headlights dashboard toggle
            this.currentVehicle.toggleHeadlights(false);

            // Update UI panels visibility
            document.getElementById('speedometer-container').classList.remove('active');
            
            // Swap touch screens overlays
            if (this.inputManager.isTouchDevice) {
                document.getElementById('mobile-controls-walk').classList.add('active');
                document.getElementById('mobile-controls-drive').classList.remove('active');
            }
        } else {
            // Enter Vehicle
            const dist = this.player.position.distanceTo(this.currentVehicle.position);
            if (dist < 4.8) {
                this.isDriving = true;
                this.player.mesh.visible = false;
                this.currentVehicle.speed = 0;
                
                // Show Speedometer dashboard overlay
                document.getElementById('speedometer-container').classList.add('active');

                // Swap touch screens overlays
                if (this.inputManager.isTouchDevice) {
                    document.getElementById('mobile-controls-walk').classList.remove('active');
                    document.getElementById('mobile-controls-drive').classList.add('active');
                }
            }
        }
        this.inputManager.resetActionKeys();
    }

    handleHeadlightsToggle() {
        if (this.isDriving && this.currentVehicle) {
            this.currentVehicle.toggleHeadlights();
        }
        this.inputManager.resetActionKeys();
    }

    toggleCameraMode() {
        const modes = ['follow', 'cockpit', 'orbit'];
        const nextIdx = (modes.indexOf(this.cameraMode) + 1) % modes.length;
        this.cameraMode = modes[nextIdx];

        if (this.cameraMode === 'orbit') {
            this.orbitControls.enabled = true;
            this.orbitControls.target.copy(this.isDriving ? this.currentVehicle.position : this.player.position);
        } else {
            this.orbitControls.enabled = false;
        }
        this.inputManager.resetActionKeys();
    }

    playHornEffect() {
        if (this.isDriving && this.currentVehicle) {
            // Visual pulse warning indicators
            const batt = document.getElementById('indicator-battery');
            if (batt) {
                batt.classList.add('active');
                setTimeout(() => batt.classList.remove('active'), 500);
            }
        }
        this.inputManager.resetActionKeys();
    }

    respawnActiveCar() {
        if (this.currentVehicle) {
            let targetPos = new THREE.Vector3();
            if (this.isDriving) {
                targetPos.copy(this.currentVehicle.position);
            } else {
                targetPos.copy(this.player.position).add(new THREE.Vector3(0, 1, 4));
            }
            targetPos.y += 2.0; // drop from air to clear geometry lock
            this.currentVehicle.position.copy(targetPos);
            this.currentVehicle.speed = 0;
            this.currentVehicle.rotation = this.isDriving ? this.currentVehicle.rotation : 0;
            this.currentVehicle.velocity.set(0,0,0);
        }
        this.inputManager.resetActionKeys();
    }

    saveGameState() {
        if (!this.player) return;
        const state = {
            playerX: this.player.position.x,
            playerY: this.player.position.y,
            playerZ: this.player.position.z,
            isDriving: this.isDriving,
            carX: this.currentVehicle ? this.currentVehicle.position.x : 0,
            carY: this.currentVehicle ? this.currentVehicle.position.y : 0,
            carZ: this.currentVehicle ? this.currentVehicle.position.z : 0,
            carType: this.currentVehicle ? this.currentVehicle.type : 'sportscar',
            carColor: this.currentVehicle ? this.currentVehicle.color : '#e74c3c'
        };
        localStorage.setItem('horizon_drive_state', JSON.stringify(state));
        alert('Position and vehicle states saved successfully!');
    }

    loadGameState() {
        const raw = localStorage.getItem('horizon_drive_state');
        if (!raw) {
            alert('No saved position state found.');
            return;
        }
        const state = JSON.parse(raw);
        
        // Spawn car first
        this.spawnVehicle(state.carType, state.carColor);
        this.currentVehicle.position.set(state.carX, state.carY + 1.0, state.carZ);

        if (state.isDriving) {
            this.isDriving = true;
            this.player.mesh.visible = false;
            document.getElementById('speedometer-container').classList.add('active');
        } else {
            this.isDriving = false;
            this.player.mesh.visible = true;
            this.player.position.set(state.playerX, state.playerY + 0.5, state.playerZ);
            document.getElementById('speedometer-container').classList.remove('active');
        }
        alert('State restored successfully!');
    }

    // --- Weather & Cycle Loop Ticks ---
    updateEnvironment(dt) {
        // 1. Day / Night Sun orbit rotation
        // Day/night slider coordinates time mapping to solar angles
        // Sunny noon is at 12:00. Night is 20:00 to 04:00
        const angle = ((this.timeOfDay - 6.0) / 24) * Math.PI * 2;
        this.sunLight.position.x = Math.cos(angle) * 200;
        this.sunLight.position.y = Math.sin(angle) * 150;
        this.sunLight.position.z = 50;

        const isNight = (this.timeOfDay > 18.5 || this.timeOfDay < 5.5);

        // Adjust Ambient & Sun lights intensity smoothly based on sunrise/sunset
        let sunIntensity = Math.max(0, Math.sin(angle)) * 1.3;
        this.sunLight.intensity = sunIntensity;
        this.ambientLight.intensity = isNight ? 0.12 : 0.45;

        // Transition Night light meshes
        this.worldManager.toggleNightLights(isNight);

        // Lerp background and fog weather colors
        if (this.targetSkyColor) {
            this.scene.background.lerp(this.targetSkyColor, dt * 2.0);
            this.scene.fog.color.copy(this.scene.background);
        }
        if (this.targetFogDensity !== undefined) {
            this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, this.targetFogDensity, dt * 2.0);
        }

        // 2. Weather Rain/Snow Falling particles simulation
        if (this.weatherParticles && this.weatherParticles.material.opacity > 0) {
            // Track particles centered relative to active target
            const centerTarget = this.isDriving ? this.currentVehicle.position : this.player.position;
            this.weatherParticles.position.copy(centerTarget);

            const pos = this.weatherGeo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                let py = pos.getY(i);
                let px = pos.getX(i);
                let pz = pos.getZ(i);

                const v = this.weatherVelocities[i];
                py += v.y * dt;

                // Snowy wiggle drift horizontal movement
                if (this.isSnowing) {
                    px += Math.sin(this.clock.elapsedTime + i) * dt * 0.8;
                }

                // Warp particle limits
                if (py < -20) {
                    py = 40 + Math.random() * 10; // reset to top box sky
                    px = (Math.random() - 0.5) * 80;
                    pz = (Math.random() - 0.5) * 80;
                }

                pos.setY(i, py);
                pos.setX(i, px);
                pos.setZ(i, pz);
            }
            pos.needsUpdate = true;
        }
    }

    updateSpeedometer() {
        if (!this.isDriving || !this.currentVehicle) return;

        const rawSpeed = Math.abs(this.currentVehicle.speed) * 3.6; // convert m/s to scale km/h
        const speedKmh = Math.floor(rawSpeed);
        document.getElementById('speed-number').textContent = speedKmh;

        // Radial gauge dashoffset logic: 0 speed matches full offset 263.89, top speed 160 matches 0 offset.
        const speedPercent = Math.min(rawSpeed / 160, 1.0);
        const dashOffset = 263.89 - (speedPercent * 263.89);
        document.getElementById('speedometer-ring').style.strokeDashoffset = dashOffset;

        // Auto transmission gears
        let gear = 'D';
        if (this.currentVehicle.speed < -0.5) gear = 'R';
        else if (Math.abs(this.currentVehicle.speed) < 0.5) gear = 'N';
        else if (speedKmh > 110) gear = '6';
        else if (speedKmh > 80) gear = '5';
        else if (speedKmh > 50) gear = '4';
        else if (speedKmh > 30) gear = '3';
        else if (speedKmh > 15) gear = '2';
        else gear = '1';

        document.getElementById('gear-indicator').textContent = gear;

        // Headlight dashboard alert
        const lightInd = document.getElementById('indicator-headlights');
        if (lightInd) {
            if (this.currentVehicle.headlightsOn) lightInd.classList.add('active');
            else lightInd.classList.remove('active');
        }

        // Battery level warning icon simulation
        const battInd = document.getElementById('indicator-battery');
        if (battInd) {
            if (rawSpeed > 100) battInd.classList.add('active'); // hybrid charging
            else battInd.classList.remove('active');
        }
    }

    drawMinimap() {
        const canvas = document.getElementById('minimap-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;

        ctx.clearRect(0, 0, w, h);

        const centerTarget = this.isDriving ? this.currentVehicle.position : this.player.position;
        const playerHeading = this.isDriving ? this.currentVehicle.rotation : this.player.rotation;

        // Minimap scale: map meters to canvas pixels
        // 1m = 0.5 pixels
        const scale = 0.5;

        // Draw minimap compass text rotation
        const degree = -playerHeading * (180 / Math.PI);
        const comp = document.getElementById('compass');
        if (comp) {
            const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
            // Normalize angle between 0 and 360
            let normAngle = ((-playerHeading * (180 / Math.PI)) % 360 + 360) % 360;
            const index = Math.round(normAngle / 45) % 8;
            comp.textContent = directions[index];
        }

        // Translate drawing context so player is always in middle
        ctx.save();
        ctx.translate(w/2, h/2);
        // Rotate map according to player heading so map turns with the driver
        ctx.rotate(-playerHeading);

        // 1. Draw Riverbed channel
        ctx.fillStyle = '#0abde3';
        // river is z between -60 and +60.
        // In local coordinate, Z is vertical, X is horizontal.
        const rx = -centerTarget.x * scale;
        const rz = -centerTarget.z * scale;
        
        ctx.fillRect(-400, rz - 30, 800, 60);

        // 2. Draw Roads (Dynamic paved highways & loops from worldManager)
        ctx.strokeStyle = '#222a33';
        ctx.lineCap = 'round';
        this.worldManager.roads.forEach(r => {
            ctx.lineWidth = r.width * scale;
            ctx.beginPath();
            ctx.moveTo((r.x1 - centerTarget.x) * scale, (r.z1 - centerTarget.z) * scale);
            ctx.lineTo((r.x2 - centerTarget.x) * scale, (r.z2 - centerTarget.z) * scale);
            ctx.stroke();
        });

        // Yellow dashes down the center of minimap roads
        ctx.strokeStyle = '#f1c40f';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        this.worldManager.roads.forEach(r => {
            ctx.beginPath();
            ctx.moveTo((r.x1 - centerTarget.x) * scale, (r.z1 - centerTarget.z) * scale);
            ctx.lineTo((r.x2 - centerTarget.x) * scale, (r.z2 - centerTarget.z) * scale);
            ctx.stroke();
        });
        ctx.setLineDash([]); // clear dash state

        // 4. Draw Landmarks icons
        // Eiffel Tower: x = -150, z = 120
        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        const eifX = (-150 - centerTarget.x) * scale;
        const eifZ = (120 - centerTarget.z) * scale;
        ctx.arc(eifX, eifZ, 5, 0, Math.PI * 2);
        ctx.fill();

        // Pyramids: x = 320, z = -280
        ctx.fillStyle = '#d3a261';
        const pyrX = (320 - centerTarget.x) * scale;
        const pyrZ = (-280 - centerTarget.z) * scale;
        ctx.fillRect(pyrX - 4, pyrZ - 4, 8, 8);

        // 5. Draw NPC Traffic dots
        ctx.fillStyle = '#f1c40f';
        this.npcTrafficList.forEach(car => {
            const cx = (car.position.x - centerTarget.x) * scale;
            const cz = (car.position.z - centerTarget.z) * scale;
            ctx.beginPath();
            ctx.arc(cx, cz, 3, 0, Math.PI * 2);
            ctx.fill();
        });

        // Restore context
        ctx.restore();
    }

    updateInteractionTips() {
        const tip = document.getElementById('interaction-tip');
        const tipText = document.getElementById('tip-text');

        if (this.isDriving) {
            tip.classList.add('active');
            tipText.textContent = 'Exit vehicle';
        } else if (this.currentVehicle) {
            const dist = this.player.position.distanceTo(this.currentVehicle.position);
            if (dist < 4.8) {
                tip.classList.add('active');
                tipText.textContent = `Enter ${this.currentVehicle.type.toUpperCase()}`;
            } else {
                tip.classList.remove('active');
            }
        } else {
            tip.classList.remove('active');
        }
    }

    updateCameras(dt) {
        if (this.cameraMode === 'orbit') {
            // let OrbitControls handle positions
            this.orbitControls.update();
            return;
        }

        const target = this.isDriving ? this.currentVehicle.position : this.player.position;
        const targetRot = this.isDriving ? this.currentVehicle.rotation : this.player.rotation;

        if (this.cameraMode === 'cockpit' && this.isDriving) {
            // Interior first-person view
            // Position slightly offset forward/up inside cabin
            const headOffset = new THREE.Vector3(0.0, this.currentVehicle.height * 0.7, this.currentVehicle.length * 0.1);
            headOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), targetRot);

            const camPos = target.clone().add(headOffset);
            this.camera.position.copy(camPos);

            // Look forward with steering drift yaw
            const lookPos = camPos.clone().add(new THREE.Vector3(
                Math.sin(this.cameraYaw),
                -Math.sin(this.cameraPitch),
                Math.cos(this.cameraYaw)
            ));
            this.camera.lookAt(lookPos);
        } else {
            // Third Person Follow View
            // Camera position behind target based on target rotation + right click mouse look offsets
            const yaw = targetRot + this.cameraYaw;
            
            // Camera distance logic
            const currentDist = this.isDriving ? (this.cameraDistance * 1.5 + Math.abs(this.currentVehicle.speed) * 0.12) : this.cameraDistance;

            const camOffset = new THREE.Vector3(
                Math.sin(yaw) * -currentDist * Math.cos(this.cameraPitch),
                currentDist * Math.sin(this.cameraPitch) + (this.isDriving ? 1.0 : 0.6),
                Math.cos(yaw) * -currentDist * Math.cos(this.cameraPitch)
            );

            const targetCamPos = target.clone().add(camOffset);
            // Smooth lerp camera track
            this.camera.position.lerp(targetCamPos, dt * 10);
            
            // Look slightly above target
            const lookTarget = target.clone().add(new THREE.Vector3(0, 1.2, 0));
            this.camera.lookAt(lookTarget);
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        let dt = this.clock.getDelta();
        if (dt > 0.1) dt = 0.1; // clamp delta to prevent giant physics jumps on background tabs

        this.frameCount++;
        const now = performance.now();
        if (now - this.lastFpsUpdate >= 1000) {
            const fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
            document.getElementById('fps-counter').textContent = `${fps} FPS`;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
        }

        // Only run game loop once player is instantiated
        if (this.player) {
            const colliders = this.worldManager.colliders;

            // 1. Entities Logic Updates
            if (this.isDriving && this.currentVehicle) {
                // Update car physics
                this.currentVehicle.update(dt, this.inputManager, (x, z) => this.worldManager.getTerrainHeight(x, z), this.waterLevel, colliders);
                // Snap hidden player mesh coordinates to match vehicle positions
                this.player.position.copy(this.currentVehicle.position);
                this.player.rotation = this.currentVehicle.rotation;
                this.player.mesh.position.copy(this.player.position);
            } else {
                // Walk physics update
                this.player.update(dt, this.inputManager, (x, z) => this.worldManager.getTerrainHeight(x, z), this.waterLevel, colliders);
            }

            // 2. NPC traffic loop simulation updates
            this.npcTrafficList.forEach(car => {
                car.update(dt, (x, z) => this.worldManager.getTerrainHeight(x, z));
            });
            this.npcPedestrians.forEach(ped => {
                ped.update(dt, (x, z) => this.worldManager.getTerrainHeight(x, z));
            });

            // 3. Environmental Day/Night & Falling Weather particles
            this.updateEnvironment(dt);

            // 4. Waterfall particles splash down under the bridge
            this.worldManager.updateParticles(dt);

            // 5. Update quick custom drift smoke particles
            this.updateQuickParticles(dt);

            // 6. LOD (Level of Detail) active chunk management streaming
            const currentPos = this.isDriving ? this.currentVehicle.position : this.player.position;
            this.worldManager.updateLOD(currentPos, this.lodDistance);

            // 7. Camera follow interpolation
            this.updateCameras(dt);

            // 8. HUD & GUI dials
            this.updateSpeedometer();
            this.drawMinimap();
            this.updateInteractionTips();
        }

        // Render main viewport frame scene
        this.renderer.render(this.scene, this.camera);
    }
}

// Auto start initialization on load
window.addEventListener('DOMContentLoaded', () => {
    new GameEngine();
});
