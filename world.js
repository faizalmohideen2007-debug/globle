// world.js
// Procedural World Builder, heightmaps, bridge, waterfall, Eiffel Tower, and LOD Chunk manager.

class WorldManager {
    constructor(scene) {
        this.scene = scene;
        this.colliders = []; // bounding geometries for collision tests
        this.chunks = {};    // grid chunks for LOD streaming
        this.chunkSize = 120; // 120x120 units per chunk
        this.waterLevel = -10;

        // Visuals
        this.buildings = [];
        this.trees = [];
        this.waterfallParticles = [];

        // Define Road Segments that traverse the open world
        this.roads = [
            // Bridge Highway (Flat high span deck)
            { x1: 0, z1: -250, x2: 0, z2: 250, y1: 15.0, y2: 15.0, width: 16 },
            // North Bridge Ramp (elevation climb)
            { x1: 0, z1: -320, x2: 0, z2: -250, y1: 0.5, y2: 15.0, width: 16 },
            // South Bridge Ramp (elevation climb)
            { x1: 0, z1: 250, x2: 0, z2: 320, y1: 15.0, y2: 0.5, width: 16 },
            // City Avenue 1 (Main Downtown North-South Avenue)
            { x1: -150, z1: -250, x2: -150, z2: 250, y1: 0.5, y2: 0.5, width: 14 },
            // City Avenue 2 (Secondary Downtown North-South Avenue)
            { x1: -260, z1: -250, x2: -260, z2: 250, y1: 0.5, y2: 0.5, width: 14 },
            // City Street A (Horizontal plaza access)
            { x1: -300, z1: 90, x2: -60, z2: 90, y1: 0.5, y2: 0.5, width: 12 },
            // City Street B (Horizontal street)
            { x1: -300, z1: -90, x2: -60, z2: -90, y1: 0.5, y2: 0.5, width: 12 },
            // South Bridge Plaza connector Part A
            { x1: -150, z1: 90, x2: -150, z2: 320, y1: 0.5, y2: 0.5, width: 12 },
            // South Bridge Plaza connector Part B (Connects City Avenue 1 to South Bridge Ramp)
            { x1: -150, z1: 320, x2: 0, z2: 320, y1: 0.5, y2: 0.5, width: 12 },
            // North Scenic Forest Road Part A
            { x1: 0, z1: -320, x2: 220, z2: -320, y1: 0.5, y2: 0.5, width: 12 },
            // North Scenic Forest Road Part B (Winds around desert Pyramids)
            { x1: 220, z1: -320, x2: 220, z2: -200, y1: 0.5, y2: 0.5, width: 12 },
            // North Scenic Forest Road Part C
            { x1: 220, z1: -200, x2: 120, z2: -200, y1: 0.5, y2: 0.5, width: 12 }
        ];

        // Setup material palette
        this.initMaterials();

        // Build the physical world representation
        this.generateWorld();
    }

    initMaterials() {
        this.materials = {
            grass: new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.9, metalness: 0.1 }),
            sand: new THREE.MeshStandardMaterial({ color: 0xeccc68, roughness: 0.95 }),
            rock: new THREE.MeshStandardMaterial({ color: 0x7f8c8d, roughness: 0.9 }),
            road: new THREE.MeshStandardMaterial({ color: 0x222a33, roughness: 0.9, metalness: 0.05 }), // dark asphalt
            sidewalk: new THREE.MeshStandardMaterial({ color: 0xbdc3c7, roughness: 0.8 }),
            water: new THREE.MeshStandardMaterial({ 
                color: 0x0abde3, 
                roughness: 0.2, 
                metalness: 0.8,
                transparent: true,
                opacity: 0.8
            }),
            bridgeDeck: new THREE.MeshStandardMaterial({ color: 0x7f8c8d, metalness: 0.6, roughness: 0.4 }),
            bridgePylon: new THREE.MeshStandardMaterial({ color: 0xd2d2d2, metalness: 0.7, roughness: 0.3 }),
            cable: new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 }),
            windowGlow: new THREE.MeshStandardMaterial({ color: 0xfffaed, emissive: 0xfffaed, emissiveIntensity: 1.5 }),
            trunk: new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }),
            leaves: new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.9 }),
            pyramid: new THREE.MeshStandardMaterial({ color: 0xd3a261, roughness: 0.9 })
        };
    }

    // Check if player position falls within any graded road segment and return snapped elevation
    getRoadHeight(x, z) {
        for (let i = 0; i < this.roads.length; i++) {
            const r = this.roads[i];
            const dx = r.x2 - r.x1;
            const dz = r.z2 - r.z1;
            const lenSq = dx * dx + dz * dz;
            if (lenSq === 0) continue;

            // Vector from start to point
            const px = x - r.x1;
            const pz = z - r.z1;

            // Projection factor t
            let t = (px * dx + pz * dz) / lenSq;
            t = Math.max(0, Math.min(1, t));

            // Closest point on line
            const cx = r.x1 + t * dx;
            const cz = r.z1 + t * dz;

            // Distance to closest point
            const distSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
            if (distSq <= (r.width / 2) * (r.width / 2)) {
                // Point is on this road segment, compute height
                const height = r.y1 + t * (r.y2 - r.y1);
                return { onRoad: true, height: height };
            }
        }
        return { onRoad: false };
    }

    // Mathematical heightmap representing natural geography
    getTerrainHeight(x, z) {
        // 0. Paved Roads override terrain heights (flatten and grade terrain)
        const road = this.getRoadHeight(x, z);
        if (road.onRoad) {
            return road.height;
        }

        // 1. Check if on the Suspension Bridge
        // Bridge spans along x = 0 (from x = -10 to x = 10) between z = -250 and z = 250
        if (x > -9 && x < 9 && z > -250 && z < 250) {
            // Check if player height is close to or above the bridge deck (y = 15)
            // If they fall below y = 5, they drop into the water/terrain beneath
            if (window.gameEngine && window.gameEngine.player) {
                const currentY = window.gameEngine.isDriving ? window.gameEngine.currentVehicle.position.y : window.gameEngine.player.position.y;
                if (currentY > 4.5) {
                    return 15.0; // snapped to bridge deck
                }
            } else {
                return 15.0; // default spawn snap
            }
        }

        // 2. Scenic Waterfall Cliff
        // At z = 0, under the bridge, there is a rock wall from y = 15 down to y = -10 (water level)
        // Spanning x from -12 to 12.
        if (z > -8 && z < 8 && x > -15 && x < 15) {
            // High ledge under bridge
            if (z > 0) return 15;
            return this.waterLevel;
        }

        // 3. Central River bed (River runs along z = 0 from x = -500 to +500)
        // Except where the waterfall ledge blocks it
        let riverProfile = 0;
        if (Math.abs(z) < 60) {
            let t = Math.abs(z) / 60; // 0 at center, 1 at banks
            // Smooth step interpolation
            riverProfile = (1 - t * t) * 16;
        }

        // 4. Natural hills & mountains
        // Large hills on outer bounds (z < -350 or z > 350)
        let hills = 0;
        if (Math.abs(z) > 300) {
            let depth = (Math.abs(z) - 300) * 0.15;
            hills += Math.sin(x * 0.02) * Math.cos(z * 0.02) * depth * 3.5;
            hills += Math.cos(x * 0.05) * depth * 1.5;
        }

        // Add some micro noise for natural grassy bumpiness
        let noise = Math.sin(x * 0.1) * Math.cos(z * 0.1) * 0.3;

        let finalHeight = hills + noise - riverProfile;
        
        // Prevent landscape dropping below water level except in the riverbed
        if (Math.abs(z) >= 60 && finalHeight < 0.5) {
            finalHeight = 0.5;
        }

        return finalHeight;
    }

    generateWorld() {
        // Allocate meshes to chunks based on grid coordinate (LOD Streaming)
        // Initialize chunks array
        const gridRange = 6; // generates chunks from -6 to +6 (-720m to +720m)
        for (let cx = -gridRange; cx <= gridRange; cx++) {
            for (let cz = -gridRange; cz <= gridRange; cz++) {
                const chunkKey = `${cx},${cz}`;
                this.chunks[chunkKey] = {
                    group: new THREE.Group(),
                    cx: cx,
                    cz: cz,
                    loaded: false
                };
                this.scene.add(this.chunks[chunkKey].group);
            }
        }

        // 1. Terrain Ground mesh per chunk
        for (let cx = -gridRange; cx <= gridRange; cx++) {
            for (let cz = -gridRange; cz <= gridRange; cz++) {
                this.buildChunkTerrain(cx, cz);
            }
        }

        // 2. Water Shader Plane (spans across the riverbed)
        const waterGeo = new THREE.PlaneGeometry(1200, 120, 1, 1);
        const waterMesh = new THREE.Mesh(waterGeo, this.materials.water);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.position.set(0, this.waterLevel, 0);
        this.scene.add(waterMesh);

        // 3. Dynamic Asphalt Highways & Lanes
        this.buildRoads();

        // 4. Suspension Bridge
        this.buildBridge();

        // 5. Waterfall mesh under the bridge
        this.buildWaterfall();

        // 6. Eiffel Tower Landmark
        // Place it in the city center area (e.g. x = -150, z = 120)
        this.buildEiffelTower(-150, 120);

        // 7. Pyramids Landmark
        // Place it on the sandy natural beach border (e.g. x = 320, z = -280)
        this.buildPyramid(320, -280, 70);
        this.buildPyramid(220, -320, 45);

        // 8. City Grid (Skyscrapers & Streetlights)
        // City resides in the negative X / positive Z quadrant
        this.buildCity();

        // 9. Forest areas (Thousands of trees)
        // Forest resides on the hills (positive Z, positive X) and mountains
        this.buildForests();
    }


    addToChunk(x, z, mesh) {
        const cx = Math.floor((x + this.chunkSize / 2) / this.chunkSize);
        const cz = Math.floor((z + this.chunkSize / 2) / this.chunkSize);
        const chunkKey = `${cx},${cz}`;
        if (this.chunks[chunkKey]) {
            this.chunks[chunkKey].group.add(mesh);
        } else {
            // fallback to scene directly if outside active grid
            this.scene.add(mesh);
        }
    }

    buildRoads() {
        const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: 0.5 });
        const dashGeo = new THREE.BoxGeometry(0.18, 0.02, 2.5);

        this.roads.forEach(r => {
            const dx = r.x2 - r.x1;
            const dy = r.y2 - r.y1;
            const dz = r.z2 - r.z1;
            const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (length === 0) return;

            // Paved Asphalt Mesh
            const roadGeo = new THREE.BoxGeometry(r.width, 0.08, length);
            const roadMesh = new THREE.Mesh(roadGeo, this.materials.road);
            
            // Set position at midpoint
            const mx = (r.x1 + r.x2) / 2;
            const my = (r.y1 + r.y2) / 2;
            const mz = (r.z1 + r.z2) / 2;
            roadMesh.position.set(mx, my + 0.04, mz);

            // Calculate rotations (yaw for heading, pitch for slope)
            const yaw = Math.atan2(dx, dz);
            const pitch = -Math.asin(dy / length);
            roadMesh.rotation.set(pitch, yaw, 0, 'YXZ');
            roadMesh.receiveShadow = true;
            
            // Add to chunk based on midpoint
            this.addToChunk(mx, mz, roadMesh);

            // Center dash lines
            const numDashes = Math.floor(length / 6);
            for (let i = 0; i < numDashes; i++) {
                const t = (i * 6 + 3) / length;
                const dash = new THREE.Mesh(dashGeo, yellowMat);
                // Position along segment line
                const dxDash = t * dx;
                const dyDash = t * dy;
                const dzDash = t * dz;
                dash.position.set(r.x1 + dxDash, r.y1 + dyDash + 0.09, r.z1 + dzDash);
                dash.rotation.set(pitch, yaw, 0, 'YXZ');
                this.addToChunk(r.x1 + dxDash, r.z1 + dzDash, dash);
            }
        });
    }

    buildChunkTerrain(cx, cz) {
        const size = this.chunkSize;
        const startX = cx * size - size / 2;
        const startZ = cz * size - size / 2;

        // Create detailed terrain plane for chunk
        // 12 segments for decent performance and geometry snap
        const segments = 12;
        const geo = new THREE.PlaneGeometry(size, size, segments, segments);
        
        // Displace vertices based on getTerrainHeight
        const posAttr = geo.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
            let vx = posAttr.getX(i) + cx * size;
            let vz = -posAttr.getY(i) + cz * size; // Plane geometry Y maps to world -Z
            let height = this.getTerrainHeight(vx, vz);
            posAttr.setZ(i, height); // displacement along Z in plane space
        }
        geo.computeVertexNormals();

        // Apply sandy/grassy material based on chunk sector
        let mat = this.materials.grass;
        if (cx > 1 && cz < -1) {
            mat = this.materials.sand; // Beach / desert zone
        }

        const terrainMesh = new THREE.Mesh(geo, mat);
        terrainMesh.rotation.x = -Math.PI / 2;
        terrainMesh.position.set(cx * size, 0, cz * size);
        terrainMesh.receiveShadow = true;

        this.chunks[`${cx},${cz}`].group.add(terrainMesh);
    }

    buildBridge() {
        const bridgeGroup = new THREE.Group();

        // Bridge Deck (Length 500, Width 16, Height 15)
        const deckGeo = new THREE.BoxGeometry(16, 1.2, 500);
        const deck = new THREE.Mesh(deckGeo, this.materials.bridgeDeck);
        deck.position.set(0, 14.4, 0);
        deck.receiveShadow = true;
        deck.castShadow = true;
        bridgeGroup.add(deck);

        // Add side guardrails
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 500), this.materials.bridgePylon);
        railL.position.set(-7.8, 15.3, 0);
        const railR = railL.clone();
        railR.position.x = 7.8;
        bridgeGroup.add(railL, railR);

        // Bridge support pylons (2 main towers)
        const towerGeo = new THREE.BoxGeometry(2.4, 75, 4.0);
        
        // Pylon 1
        const pylon1L = new THREE.Mesh(towerGeo, this.materials.bridgePylon);
        pylon1L.position.set(-9.5, 30, -120);
        pylon1L.castShadow = true;
        const pylon1R = pylon1L.clone();
        pylon1R.position.x = 9.5;
        bridgeGroup.add(pylon1L, pylon1R);

        // Cross beams for Pylon 1
        const beamGeo = new THREE.BoxGeometry(18, 2.0, 3.0);
        const beam1 = new THREE.Mesh(beamGeo, this.materials.bridgePylon);
        beam1.position.set(0, 48, -120);
        const beam2 = beam1.clone();
        beam2.position.y = 25;
        bridgeGroup.add(beam1, beam2);

        // Pylon 2
        const pylon2L = pylon1L.clone();
        pylon2L.position.z = 120;
        const pylon2R = pylon1R.clone();
        pylon2R.position.z = 120;
        bridgeGroup.add(pylon2L, pylon2R);

        const beam3 = beam1.clone();
        beam3.position.z = 120;
        const beam4 = beam2.clone();
        beam4.position.z = 120;
        bridgeGroup.add(beam3, beam4);

        // Cable wires (thick suspension cables running over pylons)
        // We will represent main cables using segmented cylinders / long thin boxes
        const cableGeo = new THREE.BoxGeometry(0.15, 0.15, 240);
        
        // Sloped cable back spans
        const backCableL1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 132), this.materials.cable);
        backCableL1.position.set(-9.5, 39, -185);
        backCableL1.rotation.x = 0.38; // angle down to deck anchor
        bridgeGroup.add(backCableL1);

        const backCableR1 = backCableL1.clone();
        backCableR1.position.x = 9.5;
        bridgeGroup.add(backCableR1);

        const backCableL2 = backCableL1.clone();
        backCableL2.position.z = 185;
        backCableL2.rotation.x = -0.38;
        bridgeGroup.add(backCableL2);

        const backCableR2 = backCableL2.clone();
        backCableR2.position.x = 9.5;
        bridgeGroup.add(backCableR2);

        // Main center span cables
        const centerCableL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 240), this.materials.cable);
        centerCableL.position.set(-9.5, 42, 0);
        // dip center slightly
        centerCableL.rotation.x = 0;
        bridgeGroup.add(centerCableL);

        const centerCableR = centerCableL.clone();
        centerCableR.position.x = 9.5;
        bridgeGroup.add(centerCableR);

        // Vertical suspension rods (thin ropes going down to deck)
        for (let z = -230; z <= 230; z += 15) {
            if (Math.abs(z) === 120) continue; // skip pylons
            
            // Calculate height of suspension cable at this Z
            let cableHeight = 15;
            if (Math.abs(z) < 120) {
                // Parabolic shape approximation
                let ratio = Math.abs(z) / 120;
                cableHeight = 15 + (1 - ratio * ratio) * 28 + 15;
            } else {
                let ratio = (Math.abs(z) - 120) / 130;
                cableHeight = 15 + (1 - ratio) * 45;
            }

            const rodHeight = cableHeight - 15.0;
            if (rodHeight > 1.0) {
                const rodGeo = new THREE.CylinderGeometry(0.04, 0.04, rodHeight, 4);
                const rodL = new THREE.Mesh(rodGeo, this.materials.cable);
                rodL.position.set(-9.3, 15.0 + rodHeight/2, z);
                
                const rodR = rodL.clone();
                rodR.position.x = 9.3;

                bridgeGroup.add(rodL, rodR);
            }
        }

        this.scene.add(bridgeGroup);

        // Add colliders for pylons so vehicles/characters bounce off them
        this.colliders.push({ type: 'box', minX: -11, maxX: -8, minZ: -122, maxZ: -118, minY: 14.4, maxY: 100 });
        this.colliders.push({ type: 'box', minX: 8, maxX: 11, minZ: -122, maxZ: -118, minY: 14.4, maxY: 100 });
        this.colliders.push({ type: 'box', minX: -11, maxX: -8, minZ: 118, maxZ: 122, minY: 14.4, maxY: 100 });
        this.colliders.push({ type: 'box', minX: 8, maxX: 11, minZ: 118, maxZ: 122, minY: 14.4, maxY: 100 });
    }

    buildWaterfall() {
        // High rock ledge that river drops off
        const cliffGeo = new THREE.BoxGeometry(20, 26, 6);
        const cliff = new THREE.Mesh(cliffGeo, this.materials.rock);
        cliff.position.set(0, 2.0, 3); // z=3 under bridge
        cliff.castShadow = true;
        cliff.receiveShadow = true;
        this.scene.add(cliff);

        // Waterfall visual mesh (translucent blue foam plane)
        const foamGeo = new THREE.PlaneGeometry(16, 26, 1, 1);
        const foamMat = new THREE.MeshBasicMaterial({ 
            color: 0xebf8fa, 
            transparent: true, 
            opacity: 0.65,
            side: THREE.DoubleSide
        });
        const foam = new THREE.Mesh(foamGeo, foamMat);
        foam.position.set(0, 2.0, 0.1);
        this.scene.add(foam);

        // Add to colliders so cars don't fall through the rock ledge cliff
        this.colliders.push({ type: 'box', minX: -10, maxX: 10, minZ: 0.0, maxZ: 6.0, minY: -10, maxY: 15.0 });
    }

    // Call inside frame render loop to animate waterfall and weather particles
    updateParticles(dt) {
        // 1. Waterfall Splash particles
        // Spawn 3 particles per frame
        for (let i = 0; i < 3; i++) {
            const p = new THREE.Mesh(
                new THREE.SphereGeometry(0.18 + Math.random() * 0.2, 5, 5),
                new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })
            );
            // Spawn at random width of waterfall deck lip (x = -7.5 to +7.5, y = 14.5, z = 0.2)
            p.position.set(
                (Math.random() - 0.5) * 15,
                14.2,
                0.2
            );
            p.userData = {
                vy: -3 - Math.random() * 8, // downward velocity
                vx: (Math.random() - 0.5) * 1.5,
                vz: Math.random() * 1.0,
                life: 1.0, // starts full life
                decay: 0.4 + Math.random() * 0.5
            };
            this.scene.add(p);
            this.waterfallParticles.push(p);
        }

        // Update waterfall particles
        for (let i = this.waterfallParticles.length - 1; i >= 0; i--) {
            const p = this.waterfallParticles[i];
            const u = p.userData;

            p.position.y += u.vy * dt;
            p.position.x += u.vx * dt;
            p.position.z += u.vz * dt;

            // gravity acceleration
            u.vy -= 12 * dt;

            // check water splash down
            if (p.position.y <= this.waterLevel) {
                p.position.y = this.waterLevel;
                // splash out sideways
                u.vy = 2 + Math.random() * 4;
                u.vx *= 3;
                u.vz += 2 + Math.random() * 3;
            }

            // Age decay
            u.life -= u.decay * dt;
            p.material.opacity = u.life;
            p.scale.addScalar(dt * 0.6); // expand mist size

            if (u.life <= 0 || p.position.z > 35) {
                this.scene.remove(p);
                p.geometry.dispose();
                p.material.dispose();
                this.waterfallParticles.splice(i, 1);
            }
        }
    }

    buildEiffelTower(tx, tz) {
        const tower = new THREE.Group();
        tower.position.set(tx, 0.5, tz);

        // 4 Legs arching upwards
        const legGeo = new THREE.BoxGeometry(2.0, 24, 2.0);
        
        const legFL = new THREE.Mesh(legGeo, this.materials.bridgePylon);
        legFL.position.set(-8, 11.5, 8);
        legFL.rotation.z = -0.22;
        legFL.rotation.x = 0.22;
        legFL.castShadow = true;
        tower.add(legFL);

        const legFR = legFL.clone();
        legFR.position.x = 8;
        legFR.rotation.z = 0.22;
        tower.add(legFR);

        const legBL = legFL.clone();
        legBL.position.z = -8;
        legBL.rotation.x = -0.22;
        tower.add(legBL);

        const legBR = legFR.clone();
        legBR.position.z = -8;
        legBR.rotation.x = -0.22;
        tower.add(legBR);

        // Platform 1 (Height 20)
        const plat1Geo = new THREE.BoxGeometry(18, 1.5, 18);
        const plat1 = new THREE.Mesh(plat1Geo, this.materials.bridgePylon);
        plat1.position.y = 23;
        plat1.castShadow = true;
        tower.add(plat1);

        // Middle Section (Tapers closer)
        const midLegGeo = new THREE.BoxGeometry(1.2, 22, 1.2);
        
        const midL1 = new THREE.Mesh(midLegGeo, this.materials.bridgePylon);
        midL1.position.set(-4, 33, 4);
        midL1.rotation.z = -0.15;
        midL1.rotation.x = 0.15;
        tower.add(midL1);

        const midL2 = midL1.clone();
        midL2.position.x = 4;
        midL2.rotation.z = 0.15;
        tower.add(midL2);

        const midL3 = midL1.clone();
        midL3.position.z = -4;
        midL3.rotation.x = -0.15;
        tower.add(midL3);

        const midL4 = midL2.clone();
        midL4.position.z = -4;
        midL4.rotation.x = -0.15;
        tower.add(midL4);

        // Platform 2 (Height 44)
        const plat2Geo = new THREE.BoxGeometry(10, 1.0, 10);
        const plat2 = new THREE.Mesh(plat2Geo, this.materials.bridgePylon);
        plat2.position.y = 44;
        plat2.castShadow = true;
        tower.add(plat2);

        // Spire Tower (Height 44 up to 72)
        const spireGeo = new THREE.CylinderGeometry(0.2, 1.8, 28, 6);
        const spire = new THREE.Mesh(spireGeo, this.materials.bridgePylon);
        spire.position.y = 58;
        spire.castShadow = true;
        tower.add(spire);

        // Flag Tip
        const tipGeo = new THREE.SphereGeometry(0.4, 8, 8);
        const tip = new THREE.Mesh(tipGeo, this.materials.windowGlow);
        tip.position.y = 72.2;
        tower.add(tip);

        // Add Spotlights on Eiffel Spire at Night
        const spireSpot = new THREE.PointLight(0x00f2fe, 0, 50);
        spireSpot.position.set(0, 72, 0);
        tower.add(spireSpot);
        this.spireLight = spireSpot; // referenced during night cycles

        this.scene.add(tower);

        // Tower physics colliders (4 individual legs)
        this.colliders.push({ type: 'cylinder', x: tx - 8, z: tz + 8, radius: 1.8, minY: 0, maxY: 25, isClimbable: true });
        this.colliders.push({ type: 'cylinder', x: tx + 8, z: tz + 8, radius: 1.8, minY: 0, maxY: 25, isClimbable: true });
        this.colliders.push({ type: 'cylinder', x: tx - 8, z: tz - 8, radius: 1.8, minY: 0, maxY: 25, isClimbable: true });
        this.colliders.push({ type: 'cylinder', x: tx + 8, z: tz - 8, radius: 1.8, minY: 0, maxY: 25, isClimbable: true });
    }

    buildPyramid(px, pz, size) {
        // Build stepped pyramid using nested smaller boxes to look detailed
        const pyramidGroup = new THREE.Group();
        pyramidGroup.position.set(px, 0.5, pz);

        const steps = 7;
        const stepHeight = size / (steps * 2);

        for (let i = 0; i < steps; i++) {
            let ratio = (steps - i) / steps;
            let currentWidth = size * ratio;
            const stepMesh = new THREE.Mesh(
                new THREE.BoxGeometry(currentWidth, stepHeight, currentWidth),
                this.materials.pyramid
            );
            stepMesh.position.y = i * stepHeight + stepHeight / 2;
            stepMesh.castShadow = true;
            stepMesh.receiveShadow = true;
            pyramidGroup.add(stepMesh);
        }

        this.scene.add(pyramidGroup);

        // Simple pyramid collider bounds
        this.colliders.push({
            type: 'box',
            minX: px - size / 2,
            maxX: px + size / 2,
            minZ: pz - size / 2,
            maxZ: pz + size / 2,
            minY: 0,
            maxY: size / 2
        });
    }

    buildCity() {
        // Standard grids in the -X range (e.g. x between -300 and -60, z between -250 and 250)
        const blockCols = 4;
        const blockRows = 4;
        const roadWidth = 14;
        const sidewalkWidth = 3;
        const blockWidth = 65;

        // Build roads & skyscrapers
        for (let col = 0; col < blockCols; col++) {
            for (let row = 0; row < blockRows; row++) {
                // Block center positions
                let bx = -260 + col * (blockWidth + roadWidth);
                let bz = -180 + row * (blockWidth + roadWidth);

                // Skip roads near the bridge ramp
                if (bx > -70 && Math.abs(bz) < 140) continue;

                // 1. Build Sidewalk block base
                const blockBaseGeo = new THREE.BoxGeometry(blockWidth, 0.3, blockWidth);
                const blockBase = new THREE.Mesh(blockBaseGeo, this.materials.sidewalk);
                blockBase.position.set(bx, 0.15, bz);
                blockBase.receiveShadow = true;
                this.addToChunk(bx, bz, blockBase);

                // 2. Build 2-4 skyscrapers on each block
                this.buildBlockBuildings(bx, bz, blockWidth);
            }
        }

        // Roads are now generated dynamically by buildRoads() aligned to map terrain
    }

    buildBlockBuildings(bx, bz, blockWidth) {
        const subdivisions = 2; // split block in 2x2 grid for buildings
        const bSize = blockWidth / subdivisions - 4; // size of building base

        for (let sx = 0; sx < subdivisions; sx++) {
            for (let sz = 0; sz < subdivisions; sz++) {
                // Building offsets
                let ox = bx - blockWidth/4 + (sx === 0 ? -bSize/2 : bSize/2);
                let oz = bz - blockWidth/4 + (sz === 0 ? -bSize/2 : bSize/2);

                // Random height skyscraper
                const height = 35 + Math.random() * 85;
                const buildingGeo = new THREE.BoxGeometry(bSize, height, bSize);
                
                // Color theme variation
                const tones = [0x2c3e50, 0x34495e, 0x7f8c8d, 0x95a5a6, 0x1e272c];
                const bTone = tones[Math.floor(Math.random() * tones.length)];
                const buildingMat = new THREE.MeshStandardMaterial({ 
                    color: bTone, 
                    roughness: 0.2, 
                    metalness: 0.7 
                });

                const bMesh = new THREE.Mesh(buildingGeo, buildingMat);
                bMesh.position.set(ox, height / 2, oz);
                bMesh.castShadow = true;
                bMesh.receiveShadow = true;
                this.addToChunk(ox, oz, bMesh);

                // Keep reference for emissions
                this.buildings.push(bMesh);

                // Add grid windows on faces
                this.buildWindowsOnSkyscraper(ox, oz, bSize, height);

                // Add building collider bounds
                this.colliders.push({
                    type: 'box',
                    minX: ox - bSize / 2,
                    maxX: ox + bSize / 2,
                    minZ: oz - bSize / 2,
                    maxZ: oz + bSize / 2,
                    minY: 0,
                    maxY: height
                });
            }
        }
    }

    buildWindowsOnSkyscraper(bx, bz, size, height) {
        // Create instanced-like grids of windows on outer walls using small emissive cubes
        // For performance, we'll keep the poly count low by drawing larger rectangular glass panels
        // Or vertical stripes of glass that light up. This gives a very modern Burj Khalifa look!
        const stripeWidth = size * 0.15;
        const stripeGeo = new THREE.BoxGeometry(stripeWidth, height - 10, 0.05);

        // Front window strip
        const stripF = new THREE.Mesh(stripeGeo, this.materials.windowGlow);
        stripF.position.set(bx, height/2, bz + size/2 + 0.02);
        this.addToChunk(bx, bz, stripF);

        // Back window strip
        const stripB = stripF.clone();
        stripB.position.z = bz - size/2 - 0.02;
        this.addToChunk(bx, bz, stripB);
    }

    buildForests() {
        // Place forests on hills and mountains where x > 100, z > 100
        const treeCount = 450;
        
        for (let i = 0; i < treeCount; i++) {
            let tx = 80 + Math.random() * 350;
            let tz = 80 + Math.random() * 400;

            // Make sure we don't spawn in the river
            if (tz < 60 && tz > -60) continue;

            let ty = this.getTerrainHeight(tx, tz);

            const tree = this.createTreeModel();
            tree.position.set(tx, ty, tz);
            this.addToChunk(tx, tz, tree);

            // Add simple tree trunk cylinder collider
            this.colliders.push({
                type: 'cylinder',
                x: tx,
                z: tz,
                radius: 0.35,
                minY: ty,
                maxY: ty + 4.0
            });
        }
    }

    createTreeModel() {
        const treeGroup = new THREE.Group();

        // Trunk
        const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.8, 6);
        const trunk = new THREE.Mesh(trunkGeo, this.materials.trunk);
        trunk.position.y = 0.9;
        trunk.castShadow = true;
        treeGroup.add(trunk);

        // Leaves (Pine style stack of cones)
        const leavesMat = this.materials.leaves;
        const leafGeo1 = new THREE.ConeGeometry(0.9, 1.6, 6);
        const leaves1 = new THREE.Mesh(leafGeo1, leavesMat);
        leaves1.position.y = 2.1;
        leaves1.castShadow = true;
        treeGroup.add(leaves1);

        const leafGeo2 = new THREE.ConeGeometry(0.7, 1.3, 6);
        const leaves2 = new THREE.Mesh(leafGeo2, leavesMat);
        leaves2.position.y = 2.8;
        leaves2.castShadow = true;
        treeGroup.add(leaves2);

        // scale tree randomly
        let scale = 0.85 + Math.random() * 0.45;
        treeGroup.scale.set(scale, scale, scale);

        return treeGroup;
    }

    // Main LOD streaming trigger
    updateLOD(playerPos, streamingDist) {
        // Go through all chunks and compute distance
        Object.keys(this.chunks).forEach(key => {
            const chunk = this.chunks[key];
            
            // Chunk center coordinates
            const chunkX = chunk.cx * this.chunkSize;
            const chunkZ = chunk.cz * this.chunkSize;

            const dist = playerPos.distanceTo(new THREE.Vector3(chunkX, playerPos.y, chunkZ));

            if (dist > streamingDist) {
                if (chunk.loaded) {
                    this.scene.remove(chunk.group);
                    chunk.loaded = false;
                }
            } else {
                if (!chunk.loaded) {
                    this.scene.add(chunk.group);
                    chunk.loaded = true;
                }
            }
        });
    }

    toggleNightLights(isNight) {
        // Toggle building window glows and Eiffel tower lighting
        const intensity = isNight ? 1.5 : 0;
        this.materials.windowGlow.emissiveIntensity = intensity;

        if (this.spireLight) {
            this.spireLight.intensity = isNight ? 3.0 : 0;
        }
    }
}
