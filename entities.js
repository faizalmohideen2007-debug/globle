// entities.js
// Procedural Character, Vehicle and NPC representations using Three.js hierarchies and custom physics

class Character {
    constructor(gender = 'male', skinColor = '#ffdbac', hairColor = '#2c3e50', clothingColor = '#ff3838') {
        this.gender = gender;
        this.skinColor = skinColor;
        this.hairColor = hairColor;
        this.clothingColor = clothingColor;

        // Position and motion
        this.position = new THREE.Vector3(0, 0.5, 0);
        this.rotation = 0; // facing direction (radians)
        this.velocity = new THREE.Vector3();
        this.speed = 0;
        this.maxWalkSpeed = 5;
        this.maxRunSpeed = 10;
        this.maxSwimSpeed = 3.5;
        this.gravity = -24;
        this.jumpForce = 8;
        this.isGrounded = true;
        this.isSwimming = false;
        this.isClimbing = false;
        this.climbSpeed = 4;
        this.height = 1.8;

        // Animation timer
        this.animTime = 0;

        // Create Three.js group
        this.mesh = new THREE.Group();
        this.buildMesh();
    }

    buildMesh() {
        // Clear existing children
        while (this.mesh.children.length > 0) {
            this.mesh.remove(this.mesh.children[0]);
        }

        const skinMat = new THREE.MeshStandardMaterial({ color: this.skinColor, roughness: 0.8 });
        const hairMat = new THREE.MeshStandardMaterial({ color: this.hairColor, roughness: 0.6 });
        const clothMat = new THREE.MeshStandardMaterial({ color: this.clothingColor, roughness: 0.7 });
        const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e272c, roughness: 0.7 });
        const shoesMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });

        // Head
        const headGeo = new THREE.SphereGeometry(0.2, 16, 16);
        this.head = new THREE.Mesh(headGeo, skinMat);
        this.head.position.y = 1.45;
        this.head.castShadow = true;
        this.mesh.add(this.head);

        // Hair
        let hairGeo;
        if (this.gender === 'male') {
            hairGeo = new THREE.BoxGeometry(0.24, 0.12, 0.24);
            this.hair = new THREE.Mesh(hairGeo, hairMat);
            this.hair.position.set(0, 0.1, -0.02);
        } else {
            // Female hair - longer
            hairGeo = new THREE.BoxGeometry(0.24, 0.25, 0.24);
            this.hair = new THREE.Mesh(hairGeo, hairMat);
            this.hair.position.set(0, 0.05, -0.05);
        }
        this.hair.castShadow = true;
        this.head.add(this.hair);

        // Torso / Body
        let torsoGeo;
        if (this.gender === 'male') {
            torsoGeo = new THREE.BoxGeometry(0.4, 0.6, 0.2);
        } else {
            torsoGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.55, 8);
        }
        this.torso = new THREE.Mesh(torsoGeo, clothMat);
        this.torso.position.y = 1.0;
        this.torso.castShadow = true;
        this.mesh.add(this.torso);

        // Hips / Pelvis
        const hipGeo = new THREE.BoxGeometry(0.38, 0.15, 0.18);
        this.hips = new THREE.Mesh(hipGeo, pantsMat);
        this.hips.position.y = 0.7;
        this.hips.castShadow = true;
        this.mesh.add(this.hips);

        // Legs (Left & Right)
        const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.6, 8);
        
        this.leftLegPivot = new THREE.Group();
        this.leftLegPivot.position.set(-0.11, 0.65, 0);
        this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
        this.leftLeg.position.y = -0.25;
        this.leftLeg.castShadow = true;
        this.leftLegPivot.add(this.leftLeg);
        this.mesh.add(this.leftLegPivot);

        this.rightLegPivot = new THREE.Group();
        this.rightLegPivot.position.set(0.11, 0.65, 0);
        this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
        this.rightLeg.position.y = -0.25;
        this.rightLeg.castShadow = true;
        this.rightLegPivot.add(this.rightLeg);
        this.mesh.add(this.rightLegPivot);

        // Shoes
        const shoeGeo = new THREE.BoxGeometry(0.09, 0.08, 0.15);
        this.leftShoe = new THREE.Mesh(shoeGeo, shoesMat);
        this.leftShoe.position.set(0, -0.32, 0.03);
        this.leftLegPivot.add(this.leftShoe);

        this.rightShoe = new THREE.Mesh(shoeGeo, shoesMat);
        this.rightShoe.position.set(0, -0.32, 0.03);
        this.rightLegPivot.add(this.rightShoe);

        // Arms (Left & Right)
        const armGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.55, 8);

        this.leftArmPivot = new THREE.Group();
        this.leftArmPivot.position.set(-0.25, 1.25, 0);
        this.leftArm = new THREE.Mesh(armGeo, clothMat);
        this.leftArm.position.y = -0.2;
        this.leftArm.castShadow = true;
        this.leftArmPivot.add(this.leftArm);
        this.mesh.add(this.leftArmPivot);

        this.rightArmPivot = new THREE.Group();
        this.rightArmPivot.position.set(0.25, 1.25, 0);
        this.rightArm = new THREE.Mesh(armGeo, clothMat);
        this.rightArm.position.y = -0.2;
        this.rightArm.castShadow = true;
        this.rightArmPivot.add(this.rightArm);
        this.mesh.add(this.rightArmPivot);

        // Hands (Skin color)
        const handGeo = new THREE.SphereGeometry(0.05, 8, 8);
        this.leftHand = new THREE.Mesh(handGeo, skinMat);
        this.leftHand.position.y = -0.45;
        this.leftArmPivot.add(this.leftHand);

        this.rightHand = new THREE.Mesh(handGeo, skinMat);
        this.rightHand.position.y = -0.45;
        this.rightArmPivot.add(this.rightHand);
    }

    updateCustomization(gender, clothingColor, hairColor, skinColor) {
        this.gender = gender;
        this.clothingColor = clothingColor;
        this.hairColor = hairColor;
        this.skinColor = skinColor;
        this.buildMesh();
    }

    update(dt, input, getTerrainHeight, waterLevel, colliders) {
        // 1. Water Detection
        if (this.position.y <= waterLevel - 0.5) {
            this.isSwimming = true;
            this.isClimbing = false;
        } else {
            this.isSwimming = false;
        }

        // 2. Climbing Detection (Check if facing close to a climbable wall)
        // Climbable walls could be special colliders or landmarks
        this.checkClimbing(input, colliders);

        // 3. Movement Physics
        let targetSpeed = 0;
        let walkSpeed = this.isSwimming ? this.maxSwimSpeed : (input.keys.sprint ? this.maxRunSpeed : this.maxWalkSpeed);

        // Calculate move direction relative to camera facing
        let moveX = 0;
        let moveZ = 0;

        if (input.keys.forward) moveZ = -1;
        if (input.keys.backward) moveZ = 1;
        if (input.keys.left) moveX = -1;
        if (input.keys.right) moveX = 1;

        // Apply input vectors if active
        let isMoving = (moveX !== 0 || moveZ !== 0);

        if (this.isClimbing) {
            // Climbing mechanics
            this.velocity.x = 0;
            this.velocity.z = 0;
            if (input.keys.forward) {
                this.velocity.y = this.climbSpeed;
            } else if (input.keys.backward) {
                this.velocity.y = -this.climbSpeed;
            } else {
                this.velocity.y = 0;
            }
            // Exit climbing if jump is pressed
            if (input.keys.jump) {
                this.isClimbing = false;
                this.velocity.y = this.jumpForce * 0.7;
                this.velocity.z = -3; // leap backwards
            }
        } else {
            // Regular Walk/Run/Swim physics
            if (isMoving) {
                targetSpeed = walkSpeed;
                // Calculate target angle based on controls + camera rotation
                let inputAngle = Math.atan2(moveX, moveZ);
                let cameraYaw = window.gameEngine ? window.gameEngine.cameraYaw : 0;
                this.rotation = cameraYaw + inputAngle;
            }

            // Lerp character speed
            this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, dt * 10);

            // Apply horizontal velocity
            this.velocity.x = Math.sin(this.rotation) * this.speed;
            this.velocity.z = Math.cos(this.rotation) * this.speed;

            // Apply gravity
            if (this.isSwimming) {
                // Buoyancy / floating mechanics
                let targetY = waterLevel - 0.6;
                // Swim up/down slightly
                if (input.keys.jump) {
                    targetY = waterLevel - 0.2;
                }
                this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, dt * 4);
                this.velocity.y = 0;
                this.isGrounded = true;
            } else {
                // Gravity on dry land
                this.velocity.y += this.gravity * dt;
                
                // Jump trigger
                if (input.keys.jump && this.isGrounded) {
                    this.velocity.y = this.jumpForce;
                    this.isGrounded = false;
                }
            }
        }

        // Apply velocity to position
        const nextPos = this.position.clone().addScaledVector(this.velocity, dt);

        // Collisions with terrain
        const terrainH = getTerrainHeight(nextPos.x, nextPos.z);
        if (!this.isSwimming && !this.isClimbing) {
            if (nextPos.y <= terrainH) {
                nextPos.y = terrainH;
                this.velocity.y = 0;
                this.isGrounded = true;
            } else {
                this.isGrounded = false;
            }
        }

        // Collisions with buildings & landmarks
        this.handleCollisions(nextPos, colliders);

        // Commit position & rotation
        this.position.copy(nextPos);
        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = this.rotation + Math.PI; // Correct model face offset

        // 4. Handle Procedural Animations
        this.animate(dt, isMoving);
    }

    checkClimbing(input, colliders) {
        // Simple proximity check for climbing pylons/landmark legs
        let canClimb = false;
        let pylonDist = 999;
        
        colliders.forEach(col => {
            if (col.isClimbable) {
                let dist = this.position.distanceTo(new THREE.Vector3(col.x, this.position.y, col.z));
                if (dist < col.radius + 1.2) {
                    canClimb = true;
                    pylonDist = dist;
                }
            }
        });

        if (canClimb && input.keys.forward) {
            this.isClimbing = true;
        }

        if (!canClimb) {
            this.isClimbing = false;
        }
    }

    handleCollisions(nextPos, colliders) {
        const radius = 0.4; // character radius
        colliders.forEach(c => {
            if (c.type === 'box') {
                // Simple box collider checks
                if (nextPos.x + radius > c.minX && nextPos.x - radius < c.maxX &&
                    nextPos.z + radius > c.minZ && nextPos.z - radius < c.maxZ &&
                    nextPos.y < c.maxY && nextPos.y + this.height > c.minY) {
                    
                    // Push character away along shortest axis
                    let dx1 = (c.maxX - (nextPos.x - radius));
                    let dx2 = ((nextPos.x + radius) - c.minX);
                    let dz1 = (c.maxZ - (nextPos.z - radius));
                    let dz2 = ((nextPos.z + radius) - c.minZ);
                    
                    let min = Math.min(dx1, dx2, dz1, dz2);
                    if (min === dx1) nextPos.x = c.maxX + radius;
                    else if (min === dx2) nextPos.x = c.minX - radius;
                    else if (min === dz1) nextPos.z = c.maxZ + radius;
                    else if (min === dz2) nextPos.z = c.minZ - radius;
                }
            } else if (c.type === 'cylinder') {
                // Cylindrical columns
                let dx = nextPos.x - c.x;
                let dz = nextPos.z - c.z;
                let dist = Math.sqrt(dx * dx + dz * dz);
                let minDist = c.radius + radius;
                if (dist < minDist && nextPos.y < c.maxY && nextPos.y + this.height > c.minY) {
                    if (dist > 0) {
                        nextPos.x = c.x + (dx / dist) * minDist;
                        nextPos.z = c.z + (dz / dist) * minDist;
                    }
                }
            }
        });
    }

    animate(dt, isMoving) {
        if (this.isSwimming) {
            // Swim animation
            this.animTime += dt * 4;
            this.mesh.rotation.x = Math.PI / 2.5; // tilt torso flat
            
            // Breaststroke arm motion
            let armSwing = Math.sin(this.animTime) * 0.8;
            this.leftArmPivot.rotation.z = -Math.PI/2 + armSwing;
            this.rightArmPivot.rotation.z = Math.PI/2 - armSwing;
            this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.5;
            this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.5;
        } else if (this.isClimbing) {
            // Climbing animation
            this.animTime += dt * 5;
            this.mesh.rotation.x = 0;
            this.leftArmPivot.rotation.x = -Math.PI + Math.sin(this.animTime) * 0.5;
            this.rightArmPivot.rotation.x = -Math.PI - Math.sin(this.animTime) * 0.5;
            this.leftLegPivot.rotation.x = Math.sin(this.animTime) * 0.4;
            this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * 0.4;
        } else if (!this.isGrounded) {
            // Jump air pose
            this.mesh.rotation.x = 0;
            this.leftArmPivot.rotation.x = -Math.PI/1.5;
            this.rightArmPivot.rotation.x = -Math.PI/1.5;
            this.leftLegPivot.rotation.x = 0.3;
            this.rightLegPivot.rotation.x = -0.3;
        } else if (isMoving) {
            // Walk or Run cycle
            const speedCoeff = this.speed / this.maxWalkSpeed;
            this.animTime += dt * 12 * speedCoeff;
            
            // Swing arms & legs back/forth
            let angle = Math.sin(this.animTime) * 0.6 * Math.min(speedCoeff, 1.3);
            
            this.leftLegPivot.rotation.x = angle;
            this.rightLegPivot.rotation.x = -angle;
            
            this.leftArmPivot.rotation.x = -angle;
            this.rightArmPivot.rotation.x = angle;
            
            // Lean forward slightly when running
            this.mesh.rotation.x = Math.min(0.15 * speedCoeff, 0.2);
        } else {
            // Idle state: soft breathing animation
            this.animTime += dt * 1.5;
            this.mesh.rotation.x = 0;
            this.leftLegPivot.rotation.x = 0;
            this.rightLegPivot.rotation.x = 0;
            
            let breathing = Math.sin(this.animTime) * 0.05;
            this.leftArmPivot.rotation.x = breathing;
            this.rightArmPivot.rotation.x = -breathing;
            this.torso.position.y = 1.0 + breathing * 0.1;
            this.head.position.y = 1.45 + breathing * 0.15;
        }
    }
}

class Vehicle {
    constructor(type = 'sportscar', color = '#e74c3c') {
        this.type = type;
        this.color = color;

        // Physics State
        this.position = new THREE.Vector3(0, 0, 0);
        this.rotation = 0; // steering heading
        this.speed = 0;
        this.steeringAngle = 0;
        this.velocity = new THREE.Vector3();
        this.slideVelocity = 0; // drifting/sideways sliding momentum

        // Tuning parameters per vehicle
        this.maxSpeed = 35;
        this.acceleration = 18;
        this.deceleration = 6;
        this.brakeForce = 25;
        this.turnRadius = 1.8;
        this.grip = 8; // Higher = less drift, lower = slippy
        this.weight = 1500; // kg

        // Visual roll and pitch variables
        this.roll = 0;
        this.pitch = 0;

        // Headlight toggle status
        this.headlightsOn = false;

        this.configureVehicleType();

        // Three.js groups
        this.mesh = new THREE.Group();
        this.wheels = [];
        this.headlights = [];
        this.buildMesh();
    }

    configureVehicleType() {
        switch (this.type) {
            case 'sportscar':
                this.maxSpeed = 45;
                this.acceleration = 24;
                this.deceleration = 5;
                this.brakeForce = 35;
                this.turnRadius = 2.2;
                this.grip = 6.5; // sporty slide
                this.height = 1.1;
                this.length = 4.2;
                this.width = 1.9;
                break;
            case 'suv':
                this.maxSpeed = 32;
                this.acceleration = 15;
                this.deceleration = 6;
                this.brakeForce = 22;
                this.turnRadius = 1.7;
                this.grip = 8.5; // stable grip
                this.height = 1.7;
                this.length = 4.5;
                this.width = 2.0;
                break;
            case 'motorcycle':
                this.maxSpeed = 40;
                this.acceleration = 28;
                this.deceleration = 8;
                this.brakeForce = 30;
                this.turnRadius = 2.8;
                this.grip = 5.0; // highly agile, leans a lot
                this.height = 1.2;
                this.length = 2.2;
                this.width = 0.8;
                break;
            case 'truck':
                this.maxSpeed = 22;
                this.acceleration = 8;
                this.deceleration = 4;
                this.brakeForce = 16;
                this.turnRadius = 1.1;
                this.grip = 12.0; // heavy load, no drift
                this.height = 2.8;
                this.length = 7.5;
                this.width = 2.4;
                break;
        }
    }

    buildMesh() {
        // Clear children
        while (this.mesh.children.length > 0) {
            this.mesh.remove(this.mesh.children[0]);
        }
        this.wheels = [];
        this.headlights = [];

        // Materials
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.color, metalness: 0.8, roughness: 0.1 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x111b24, opacity: 0.6, transparent: true, roughness: 0.05 });
        const metalMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.9, roughness: 0.2 });
        const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1f1f1f, roughness: 0.9 });
        const grillMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.8 });
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });

        // Root sub-group that handles roll/pitch leans
        this.visualBody = new THREE.Group();
        this.mesh.add(this.visualBody);

        if (this.type === 'sportscar') {
            // Sleek aerodynamic box chassis
            const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 4.0), bodyMat);
            mainBody.position.y = 0.35;
            mainBody.castShadow = true;
            mainBody.receiveShadow = true;
            this.visualBody.add(mainBody);

            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.8), glassMat);
            cabin.position.set(0, 0.75, -0.2);
            cabin.castShadow = true;
            this.visualBody.add(cabin);

            // Nose taper
            const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.3, 1.1), bodyMat);
            hood.position.set(0, 0.3, 1.7);
            hood.rotation.x = -0.15;
            hood.castShadow = true;
            this.visualBody.add(hood);

            // Spoiler
            const spoilerPostL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), metalMat);
            spoilerPostL.position.set(-0.7, 0.6, -1.8);
            const spoilerPostR = spoilerPostL.clone();
            spoilerPostR.position.x = 0.7;
            const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.35), bodyMat);
            spoilerWing.position.set(0, 0.75, -1.8);
            this.visualBody.add(spoilerPostL, spoilerPostR, spoilerWing);

            // Headlights & Taillights
            const headlightL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.08), lightMat);
            headlightL.position.set(-0.68, 0.35, 2.0);
            const headlightR = headlightL.clone();
            headlightR.position.x = 0.68;
            this.visualBody.add(headlightL, headlightR);

            const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.08), taillightMat);
            tailL.position.set(-0.7, 0.45, -2.01);
            const tailR = tailL.clone();
            tailR.position.x = 0.7;
            this.visualBody.add(tailL, tailR);

            // Wheels setup
            this.addWheel(-0.95, 0.22, 1.25, 0.45, 0.22, true); // Front Left
            this.addWheel(0.95, 0.22, 1.25, 0.45, 0.22, true);  // Front Right
            this.addWheel(-0.95, 0.22, -1.2, 0.45, 0.22, false); // Rear Left
            this.addWheel(0.95, 0.22, -1.2, 0.45, 0.22, false);  // Rear Right

        } else if (this.type === 'suv') {
            // Rugged boxy body
            const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 4.3), bodyMat);
            mainBody.position.y = 0.65;
            mainBody.castShadow = true;
            this.visualBody.add(mainBody);

            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 2.5), glassMat);
            cabin.position.set(0, 1.3, -0.4);
            cabin.castShadow = true;
            this.visualBody.add(cabin);

            // Front Grill
            const grill = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.05), grillMat);
            grill.position.set(0, 0.65, 2.16);
            this.visualBody.add(grill);

            // Headlights
            const headL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), lightMat);
            headL.position.set(-0.7, 0.75, 2.15);
            const headR = headL.clone();
            headR.position.x = 0.7;
            this.visualBody.add(headL, headR);

            // Spare tire on back
            const spareGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.2, 16);
            const spare = new THREE.Mesh(spareGeo, tyreMat);
            spare.rotation.z = Math.PI / 2;
            spare.position.set(0, 0.9, -2.25);
            spare.castShadow = true;
            this.visualBody.add(spare);

            // Large rugged wheels
            this.addWheel(-1.0, 0.35, 1.35, 0.6, 0.3, true);
            this.addWheel(1.0, 0.35, 1.35, 0.6, 0.3, true);
            this.addWheel(-1.0, 0.35, -1.35, 0.6, 0.3, false);
            this.addWheel(1.0, 0.35, -1.35, 0.6, 0.3, false);

        } else if (this.type === 'motorcycle') {
            // Slim motorcycle frame
            const frame = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.6, 1.6), metalMat);
            frame.position.y = 0.55;
            frame.castShadow = true;
            this.visualBody.add(frame);

            // Colored tank/fairing
            const tank = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, 0.75), bodyMat);
            tank.position.set(0, 0.75, 0.25);
            tank.castShadow = true;
            this.visualBody.add(tank);

            // Seat
            const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.65), tyreMat);
            seat.position.set(0, 0.65, -0.4);
            this.visualBody.add(seat);

            // Handlebars
            const bars = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.05), metalMat);
            bars.position.set(0, 0.95, 0.6);
            bars.rotation.y = 0;
            this.handlebars = bars; // keep reference to turn handlebars
            this.visualBody.add(bars);

            // Light
            const cycleLight = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), lightMat);
            cycleLight.position.set(0, 0.9, 0.85);
            this.visualBody.add(cycleLight);

            // Rear light
            const tailCycle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), taillightMat);
            tailCycle.position.set(0, 0.7, -0.82);
            this.visualBody.add(tailCycle);

            // Two wheels in a single line
            this.addWheel(0, 0.32, 0.9, 0.58, 0.16, true);  // Front Wheel
            this.addWheel(0, 0.32, -0.9, 0.58, 0.18, false); // Rear Wheel

        } else if (this.type === 'truck') {
            // Front Cab (Color body)
            const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.3, 2.0), bodyMat);
            cab.position.set(0, 0.9, 2.5);
            cab.castShadow = true;
            this.visualBody.add(cab);

            // Windshield
            const wind = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 0.05), glassMat);
            wind.position.set(0, 1.25, 3.51);
            cab.add(wind);

            // Large Box Cargo (metal/white paint)
            const cargoMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.4, roughness: 0.5 });
            const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 5.0), cargoMat);
            cargo.position.set(0, 1.5, -1.1);
            cargo.castShadow = true;
            this.visualBody.add(cargo);

            // Steel Chassis underneath
            const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 6.8), metalMat);
            chassis.position.y = 0.3;
            this.visualBody.add(chassis);

            // Headlights
            const tLightL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), lightMat);
            tLightL.position.set(-0.85, 0.45, 3.51);
            const tLightR = tLightL.clone();
            tLightR.position.x = 0.85;
            this.visualBody.add(tLightL, tLightR);

            // Heavy duty wheels (6 wheels: 2 front, 4 rear duals)
            this.addWheel(-1.1, 0.4, 2.4, 0.75, 0.35, true);   // Front Left
            this.addWheel(1.1, 0.4, 2.4, 0.75, 0.35, true);    // Front Right
            
            this.addWheel(-1.1, 0.4, -1.2, 0.75, 0.35, false); // Mid Left
            this.addWheel(1.1, 0.4, -1.2, 0.75, 0.35, false);  // Mid Right
            this.addWheel(-1.1, 0.4, -2.4, 0.75, 0.35, false); // Rear Left
            this.addWheel(1.1, 0.4, -2.4, 0.75, 0.35, false);  // Rear Right
        }

        // Setup headlight spotlights
        this.setupLightSources();
    }

    addWheel(offsetX, offsetY, offsetZ, radius, width, isSteering) {
        const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
        const hubMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.9, roughness: 0.3 });

        const wheelPivot = new THREE.Group();
        wheelPivot.position.set(offsetX, offsetY, offsetZ);

        const tyreGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
        const tyre = new THREE.Mesh(tyreGeo, tyreMat);
        tyre.rotation.z = Math.PI / 2;
        tyre.castShadow = true;
        wheelPivot.add(tyre);

        // Steel hub cap
        const hubGeo = new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width + 0.02, 12);
        const hub = new THREE.Mesh(hubGeo, hubMat);
        hub.rotation.z = Math.PI / 2;
        wheelPivot.add(hub);

        // Tread lines (visual rotation indicators)
        const treadGeo = new THREE.BoxGeometry(radius * 2.02, width * 1.02, 0.02);
        const tread = new THREE.Mesh(treadGeo, tyreMat);
        wheelPivot.add(tread);

        this.visualBody.add(wheelPivot);

        this.wheels.push({
            mesh: wheelPivot,
            offsetX: offsetX,
            offsetY: offsetY,
            offsetZ: offsetZ,
            isSteering: isSteering,
            radius: radius,
            rotation: 0
        });
    }

    setupLightSources() {
        const targetOffset = new THREE.Object3D();
        targetOffset.position.set(0, 0.5, 15); // projects light forward
        this.mesh.add(targetOffset);

        // Left Headlight Light
        const leftSpot = new THREE.SpotLight(0xfffaed, 0, 30, Math.PI / 5, 0.5, 1);
        leftSpot.position.set(this.type === 'motorcycle' ? 0 : -0.7, 0.8, 1.5);
        leftSpot.target = targetOffset;
        leftSpot.castShadow = true;
        leftSpot.shadow.mapSize.width = 512;
        leftSpot.shadow.mapSize.height = 512;
        this.mesh.add(leftSpot);
        this.headlights.push(leftSpot);

        if (this.type !== 'motorcycle') {
            // Right Headlight Light
            const rightSpot = new THREE.SpotLight(0xfffaed, 0, 30, Math.PI / 5, 0.5, 1);
            rightSpot.position.set(0.7, 0.8, 1.5);
            rightSpot.target = targetOffset;
            rightSpot.castShadow = true;
            this.mesh.add(rightSpot);
            this.headlights.push(rightSpot);
        }
    }

    toggleHeadlights(state = null) {
        this.headlightsOn = (state !== null) ? state : !this.headlightsOn;
        const intensity = this.headlightsOn ? 4.5 : 0;
        this.headlights.forEach(l => {
            l.intensity = intensity;
        });

        // Set visual indicator on dashboard
        const headlightIndicator = document.getElementById('indicator-headlights');
        if (headlightIndicator) {
            if (this.headlightsOn) {
                headlightIndicator.classList.add('active');
            } else {
                headlightIndicator.classList.remove('active');
            }
        }
    }

    updatePaintColor(newColor) {
        this.color = newColor;
        this.buildMesh();
        // Maintain headlight state after rebuilding mesh
        this.toggleHeadlights(this.headlightsOn);
    }

    update(dt, input, getTerrainHeight, waterLevel, colliders) {
        // --- 1. Vehicle Steering & Throttle Input ---
        const sensitivity = (window.gameEngine ? window.gameEngine.steeringSensitivity : 1.0);
        let steerTarget = 0;
        if (input.keys.left) steerTarget = 0.45 * sensitivity;  // steering limit (rads) adjusted by sensitivity setting
        if (input.keys.right) steerTarget = -0.45 * sensitivity;

        // Smooth steering return
        this.steeringAngle = THREE.MathUtils.lerp(this.steeringAngle, steerTarget, dt * 10);

        let accel = 0;
        if (input.keys.forward) accel += this.acceleration;
        if (input.keys.backward) accel -= this.deceleration;

        // Drifting / Handbrake (causes extreme sliding and steering boost)
        let isHandbraking = input.keys.jump;
        let gripCoeff = this.grip;
        if (isHandbraking) {
            gripCoeff *= 0.15; // drop traction drastically
            accel *= 0.5; // lower throttle
            this.steeringAngle *= 1.35; // lock steering deeper
        }

        // Apply acceleration or active friction deceleration
        if (accel !== 0) {
            this.speed += accel * dt;
        } else {
            // Natural friction / rolling resistance
            this.speed = THREE.MathUtils.lerp(this.speed, 0, dt * 2.0);
        }

        // Clamp speeds
        const maxForward = this.maxSpeed;
        const maxReverse = -this.maxSpeed * 0.4;
        this.speed = Math.max(maxReverse, Math.min(this.speed, maxForward));

        // --- 2. Drifting and Slip Physics ---
        // Steer heading changes based on speed and front wheel direction
        const speedRatio = this.speed / this.maxSpeed;
        const turnSpeed = speedRatio * this.turnRadius;
        this.rotation += this.steeringAngle * turnSpeed * dt;

        // Project velocity along forward heading
        const forwardVector = new THREE.Vector3(Math.sin(this.rotation), 0, Math.cos(this.rotation));
        const rightVector = new THREE.Vector3(Math.sin(this.rotation + Math.PI/2), 0, Math.cos(this.rotation + Math.PI/2));

        // Target sideways velocity
        const forwardSpeed = this.speed;
        const lateralSpeed = 0;

        // Slide momentum calculates the drift drift
        const slideTarget = -this.steeringAngle * this.speed * 0.65;
        this.slideVelocity = THREE.MathUtils.lerp(this.slideVelocity, slideTarget, dt * gripCoeff);

        // Merge forward vector and lateral sliding vector
        this.velocity.copy(forwardVector).multiplyScalar(forwardSpeed);
        this.velocity.addScaledVector(rightVector, this.slideVelocity);

        // Apply velocity to position
        const nextPos = this.position.clone().addScaledVector(this.velocity, dt);

        // --- 3. Collisions & Terrain Snap ---
        const terrainH = getTerrainHeight(nextPos.x, nextPos.z);
        
        // Prevent cars driving underwater deeply, limit or bounce them
        if (terrainH < waterLevel - 2) {
            // car hit deep water, slow down and sink / float
            this.speed = THREE.MathUtils.lerp(this.speed, 0, dt * 10);
            nextPos.y = THREE.MathUtils.lerp(nextPos.y, waterLevel - 0.9, dt * 5);
        } else {
            // Snap to terrain surface
            nextPos.y = terrainH;
        }

        // Building Collisions
        this.handleCollisions(nextPos, colliders);

        // Commit Position and Heading
        this.position.copy(nextPos);
        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = this.rotation;

        // --- 4. Visual Body Roll and Pitch Suspensions ---
        // pitch is based on acceleration/deceleration
        const pitchTarget = -accel * 0.003;
        this.pitch = THREE.MathUtils.lerp(this.pitch, pitchTarget, dt * 8);

        // roll is based on turning speed
        const rollTarget = -this.steeringAngle * speedRatio * (this.type === 'motorcycle' ? 0.8 : 0.15);
        this.roll = THREE.MathUtils.lerp(this.roll, rollTarget, dt * 10);

        this.visualBody.rotation.z = this.roll;
        this.visualBody.rotation.x = this.pitch;

        // --- 5. Visual Wheel Updates (Rotation and Steering Pivot) ---
        this.wheels.forEach(w => {
            // Wheel spin based on distance traveled
            w.rotation += (this.speed / w.radius) * dt;
            const tyreMesh = w.mesh.children[0];
            const hubMesh = w.mesh.children[1];
            const treadMesh = w.mesh.children[2];

            // Spin tyre parts
            tyreMesh.rotation.x = w.rotation;
            hubMesh.rotation.x = w.rotation;
            treadMesh.rotation.x = w.rotation;

            // Turn front wheels if steering
            if (w.isSteering) {
                w.mesh.rotation.y = this.steeringAngle * 0.9;
            }
        });

        // Rotate motorcycle handlebars
        if (this.type === 'motorcycle' && this.handlebars) {
            this.handlebars.rotation.y = this.steeringAngle * 0.7;
        }

        // Particle generation trigger (smoke, exhaust, drift tracks)
        if (window.gameEngine && (isHandbraking && Math.abs(this.speed) > 10)) {
            window.gameEngine.spawnDriftParticles(this.position, this.rotation);
        }
    }

    handleCollisions(nextPos, colliders) {
        // Vehicle collision sizes
        const sizeX = this.width;
        const sizeZ = this.length;
        const colRadius = Math.max(sizeX, sizeZ) * 0.45;

        colliders.forEach(c => {
            if (c.type === 'box') {
                if (nextPos.x + colRadius > c.minX && nextPos.x - colRadius < c.maxX &&
                    nextPos.z + colRadius > c.minZ && nextPos.z - colRadius < c.maxZ &&
                    nextPos.y < c.maxY && nextPos.y + this.height > c.minY) {

                    // Bounce response: invert speed and push away
                    this.speed = -this.speed * 0.35;
                    this.slideVelocity = -this.slideVelocity * 0.5;

                    let dx1 = (c.maxX - (nextPos.x - colRadius));
                    let dx2 = ((nextPos.x + colRadius) - c.minX);
                    let dz1 = (c.maxZ - (nextPos.z - colRadius));
                    let dz2 = ((nextPos.z + colRadius) - c.minZ);
                    
                    let min = Math.min(dx1, dx2, dz1, dz2);
                    if (min === dx1) nextPos.x = c.maxX + colRadius;
                    else if (min === dx2) nextPos.x = c.minX - colRadius;
                    else if (min === dz1) nextPos.z = c.maxZ + colRadius;
                    else if (min === dz2) nextPos.z = c.minZ - colRadius;
                }
            } else if (c.type === 'cylinder') {
                let dx = nextPos.x - c.x;
                let dz = nextPos.z - c.z;
                let dist = Math.sqrt(dx * dx + dz * dz);
                let minDist = c.radius + colRadius;
                if (dist < minDist && nextPos.y < c.maxY && nextPos.y + this.height > c.minY) {
                    this.speed = -this.speed * 0.3;
                    this.slideVelocity = -this.slideVelocity * 0.4;
                    if (dist > 0) {
                        nextPos.x = c.x + (dx / dist) * minDist;
                        nextPos.z = c.z + (dz / dist) * minDist;
                    }
                }
            }
        });
    }
}

// Simple Traffic Vehicle AI NPC
class NPCTrafficCar {
    constructor(path, speed = 8, color = '#2ecc71') {
        this.path = path; // array of THREE.Vector3 path coordinates
        this.pathIndex = 0;
        this.speed = speed;
        this.color = color;
        this.position = new THREE.Vector3().copy(this.path[0]);
        this.rotation = 0;

        this.mesh = new THREE.Group();
        this.buildMesh();
    }

    buildMesh() {
        const bodyGeo = new THREE.BoxGeometry(1.6, 0.7, 3.6);
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.3 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.45;
        body.castShadow = true;
        this.mesh.add(body);

        const cabinGeo = new THREE.BoxGeometry(1.3, 0.5, 1.8);
        const cabinMat = new THREE.MeshStandardMaterial({ color: 0x111b24, opacity: 0.7, transparent: true });
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(0, 0.95, -0.2);
        cabin.castShadow = true;
        this.mesh.add(cabin);

        // Wheels (simple placeholders)
        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.22, 10);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        
        const wheelFL = new THREE.Mesh(wheelGeo, wheelMat);
        wheelFL.rotation.z = Math.PI / 2;
        wheelFL.position.set(-0.85, 0.35, 1.1);
        this.mesh.add(wheelFL);

        const wheelFR = wheelFL.clone();
        wheelFR.position.x = 0.85;
        this.mesh.add(wheelFR);

        const wheelRL = wheelFL.clone();
        wheelRL.position.set(-0.85, 0.35, -1.1);
        this.mesh.add(wheelRL);

        const wheelRR = wheelRL.clone();
        wheelRR.position.x = 0.85;
        this.mesh.add(wheelRR);
    }

    update(dt, getTerrainHeight) {
        if (this.path.length === 0) return;

        // Travel along path waypoints
        const target = this.path[this.pathIndex];
        const dir = new THREE.Vector3().subVectors(target, this.position);
        dir.y = 0; // ignore altitude difference in steering
        
        const distance = dir.length();
        if (distance < 1.5) {
            // Next waypoint
            this.pathIndex = (this.pathIndex + 1) % this.path.length;
        }

        dir.normalize();
        this.position.addScaledVector(dir, this.speed * dt);
        
        // Get terrain snapping
        this.position.y = getTerrainHeight(this.position.x, this.position.z);
        this.mesh.position.copy(this.position);

        // Face movement direction
        this.rotation = Math.atan2(dir.x, dir.z);
        this.mesh.rotation.y = this.rotation;
    }
}

// Simple Pedestrian NPC
class NPCPedestrian {
    constructor(path, speed = 1.8, clothingColor = '#9b59b6') {
        this.path = path;
        this.pathIndex = 0;
        this.speed = speed;
        this.clothingColor = clothingColor;
        this.position = new THREE.Vector3().copy(this.path[0]);
        this.rotation = 0;
        this.animTime = Math.random() * 10;

        this.mesh = new THREE.Group();
        this.buildMesh();
    }

    buildMesh() {
        const bodyGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.7, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.clothingColor });
        this.body = new THREE.Mesh(bodyGeo, bodyMat);
        this.body.position.y = 0.85;
        this.body.castShadow = true;
        this.mesh.add(this.body);

        const headGeo = new THREE.SphereGeometry(0.12, 8, 8);
        const headMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.y = 1.35;
        this.mesh.add(head);

        // simple legs for walking swing
        const legGeo = new THREE.BoxGeometry(0.08, 0.5, 0.08);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e272c });

        this.leftLeg = new THREE.Mesh(legGeo, legMat);
        this.leftLeg.position.set(-0.06, 0.25, 0);
        this.mesh.add(this.leftLeg);

        this.rightLeg = new THREE.Mesh(legGeo, legMat);
        this.rightLeg.position.set(0.06, 0.25, 0);
        this.mesh.add(this.rightLeg);
    }

    update(dt, getTerrainHeight) {
        if (this.path.length === 0) return;

        const target = this.path[this.pathIndex];
        const dir = new THREE.Vector3().subVectors(target, this.position);
        dir.y = 0;

        const distance = dir.length();
        if (distance < 1.0) {
            this.pathIndex = (this.pathIndex + 1) % this.path.length;
        }

        dir.normalize();
        this.position.addScaledVector(dir, this.speed * dt);
        this.position.y = getTerrainHeight(this.position.x, this.position.z);
        this.mesh.position.copy(this.position);

        this.rotation = Math.atan2(dir.x, dir.z);
        this.mesh.rotation.y = this.rotation;

        // Swing legs procedural walk
        this.animTime += dt * 8;
        let angle = Math.sin(this.animTime) * 0.45;
        this.leftLeg.rotation.x = angle;
        this.rightLeg.rotation.x = -angle;
    }
}
