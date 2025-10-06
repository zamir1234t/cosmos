class SolarSystem {
    constructor() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 10000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        
        this.planets = [];
        this.timeScale = 1;
        this.showOrbits = true;
        this.rotationEnabled = true;
        this.rotate = this.createEllipticalOrbit(100, 0.1);
        
        // Объекты пояса астероидов
        this.asteroids = [];
        this.asteroidGroup = new THREE.Group();
        this.scene.add(this.asteroidGroup);
        
        // Тайминг для обновления частиц Солнца
        this.lastTime = performance.now();
        
        this.init();
        this.createCelestialBodies();
        this.animate();
    }

    init() {
        // Настройка рендерера
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        document.body.appendChild(this.renderer.domElement);

        // Освещение
        const ambientLight = new THREE.AmbientLight(0x333333);
        this.scene.add(ambientLight);

        const sunLight = new THREE.PointLight(0xffffff, 2, 1000);
        this.scene.add(sunLight);

        // Позиция камеры
        this.camera.position.set(0, 200, 400);
        // Ограничения приближения/отдаления камеры (по оси Z)
        this.minZoomZ = 50;
        this.maxZoomZ = 1200;
        
        // Обработчики событий
        this.setupControls();
        window.addEventListener('resize', () => this.onWindowResize());
    }

    createCelestialBodies() {
        // Реальные данные планет (масштабированные для визуализации)
        const planetData = [
            { name: 'sun', radius: 20, color: 0xffff00, rotationSpeed: 0.004, orbitRadius: 0, orbitSpeed: 0 },
            { name: 'mercury', radius: 3.2, color: 0x8c8c8c, rotationSpeed: 0.004, orbitRadius: 60, orbitSpeed: 0.01 },
            { name: 'venus', radius: 6.0, color: 0xe6b87e, rotationSpeed: 0.002, orbitRadius: 90, orbitSpeed: 0.007 },
            { name: 'earth', radius: 6.3, color: 0x1e90ff, rotationSpeed: 0.01, orbitRadius: 130, orbitSpeed: 0.005 },
            { name: 'mars', radius: 3.4, color: 0xff4500, rotationSpeed: 0.008, orbitRadius: 180, orbitSpeed: 0.004 },
            { name: 'jupiter', radius: 14, color: 0xffa500, rotationSpeed: 0.02, orbitRadius: 250, orbitSpeed: 0.002 },
            { name: 'saturn', radius: 12, color: 0xffd700, rotationSpeed: 0.018, orbitRadius: 320, orbitSpeed: 0.0015 },
            { name: 'uranus', radius: 8, color: 0x87ceeb, rotationSpeed: 0.012, orbitRadius: 380, orbitSpeed: 0.001 },
            { name: 'neptune', radius: 7.8, color: 0x4169e1, rotationSpeed: 0.01, orbitRadius: 440, orbitSpeed: 0.0008 }
        ];

        planetData.forEach(data => {
            const geometry = new THREE.SphereGeometry(data.radius, 32, 32);
            const material = new THREE.MeshPhongMaterial({ 
                color: data.color,
                shininess: 30
            });
            
            const planet = new THREE.Mesh(geometry, material);
            planet.userData = {
                rotationSpeed: data.rotationSpeed,
                orbitRadius: data.orbitRadius,
                orbitSpeed: data.orbitSpeed,
                angle: Math.random() * Math.PI * 2
            };

            if (data.name === 'sun') {
                // Сделаем Солнце светящимся
                material.emissive = new THREE.Color(0xffff00);
                material.emissiveIntensity = 0.5;
                this.sun = planet; // сохраняем ссылку на Солнце
                this.scene.add(planet);
            } else {
                // Создаем орбиту для планет
                if (this.showOrbits) {
                    this.createOrbit(data.orbitRadius);
                }
                
                const planetGroup = new THREE.Group();
                planetGroup.add(planet);
                this.scene.add(planetGroup);
                this.planets.push({ group: planetGroup, mesh: planet, data: planet.userData });
            }
        });

        // Добавляем кольца Сатурну
        this.addSaturnRings();

        // Создаем пояс астероидов между орбитами Марса и Юпитера
        this.createAsteroidBelt();
        // Частицы вокруг Солнца
        this.createSunParticles();
    }

    createOrbit(radius) {
        const orbitGeometry = new THREE.RingGeometry(radius - 0.5, radius + 0.5, 128);
        const orbitMaterial = new THREE.MeshBasicMaterial({ 
            color: 0x444444, 
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.3
        });
        const orbit = new THREE.Mesh(orbitGeometry, orbitMaterial);
        orbit.rotation.x = Math.PI / 2;
        this.scene.add(orbit);
    }
    createSunParticles(options = {}){
        if (!this.sun) return; // Солнце должно быть создано

        const {
            count = 800,          // число частиц
            color = 0xffff66,     // цвет
            size = 1.2,           // размер точки
            maxLife = 2.0,        // сек
            baseSpeed = 25.0,     // базовая скорость выброса
            spawnFraction = 0.9   // где спавнить внутри Солнца (доля радиуса)
        } = options;

        // Радиус Солнца из геометрии (установлен при создании)
        const sunRadius = this.sun.geometry.parameters.radius;
        const spawnRadius = sunRadius * spawnFraction;

        // Буферы
        this.sunParticlePositions = new Float32Array(count * 3);
        this.sunParticleData = new Array(count);

        // Вспомогательная функция респавна i-й частицы
        const respawn = (i) => {
            // Случайная точка внутри сферы радиуса spawnRadius
            let x, y, z;
            // метод отклонения: случайная точка в кубе до тех пор, пока не попадем в сферу
            do {
                x = (Math.random() * 2 - 1) * spawnRadius;
                y = (Math.random() * 2 - 1) * spawnRadius;
                z = (Math.random() * 2 - 1) * spawnRadius;
            } while (x*x + y*y + z*z > spawnRadius*spawnRadius);

            const idx = i * 3;
            this.sunParticlePositions[idx]     = this.sun.position.x + x;
            this.sunParticlePositions[idx + 1] = this.sun.position.y + y;
            this.sunParticlePositions[idx + 2] = this.sun.position.z + z;

            // Направление от центра наружу + небольшой шум
            const dir = new THREE.Vector3(x, y, z).normalize();
            const tangentJitter = new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3,
                (Math.random() - 0.5) * 0.3
            );
            dir.add(tangentJitter).normalize();

            const speed = baseSpeed * (0.6 + Math.random() * 0.8); // разброс скорости
            const vx = dir.x * speed;
            const vy = dir.y * speed;
            const vz = dir.z * speed;

            this.sunParticleData[i] = {
                vx, vy, vz,
                life: Math.random() * maxLife,
                maxLife,
                sunRadius
            };
        };

        for (let i = 0; i < count; i++) {
            respawn(i);
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(this.sunParticlePositions, 3));

        const material = new THREE.PointsMaterial({
            color,
            size,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.sunParticles = new THREE.Points(geometry, material);
        this.scene.add(this.sunParticles);
        this._respawnSunParticle = respawn; // сохраним для переиспользования в animate
    }

    addSaturnRings() {
        const saturn = this.planets.find(p => p.data.orbitRadius === 320);
        if (saturn) {
            const ringGeometry = new THREE.RingGeometry(16, 24, 64);
            const ringMaterial = new THREE.MeshBasicMaterial({ 
                color: 0xffd700, 
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.7
            });
            const rings = new THREE.Mesh(ringGeometry, ringMaterial);
            rings.rotation.x = Math.PI / 2;
            saturn.group.add(rings);
        }
    }

    // Генерация пояса астероидов между Марсом (~180) и Юпитером (~250)
    createAsteroidBelt() {
        const count = 600;
        const innerRadius = 200;
        const outerRadius = 300;
        
        for (let i = 0; i < count; i++) {
            const radius = THREE.MathUtils.lerp(innerRadius, outerRadius, Math.random());
            const size = THREE.MathUtils.lerp(0.2, 1.0, Math.random());
            const angle = Math.random() * Math.PI * 2;
            const orbitSpeed = THREE.MathUtils.lerp(0.0005, 0.0015, Math.random());
            const yOffset = THREE.MathUtils.lerp(-5, 5, Math.random()); // небольшая толщина пояса

            const geom = new THREE.SphereGeometry(size, 6, 6);
            const mat = new THREE.MeshPhongMaterial({ color: 0x888888, shininess: 10 });
            const asteroid = new THREE.Mesh(geom, mat);
            asteroid.userData = { orbitRadius: radius, angle, orbitSpeed, yOffset };

            asteroid.position.set(
                Math.cos(angle) * radius,
                yOffset,
                Math.sin(angle) * radius
            );

            this.asteroidGroup.add(asteroid);
            this.asteroids.push(asteroid);
        }
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.planets.forEach(planet => {
            if (this.rotationEnabled) {
                // Вращение вокруг своей оси
                planet.mesh.rotation.y += planet.data.rotationSpeed * this.timeScale;
                
                // Движение по орбите
                planet.data.angle += planet.data.orbitSpeed * this.timeScale;
                planet.group.position.x = Math.cos(planet.data.angle) * planet.data.orbitRadius;
                planet.group.position.z = Math.sin(planet.data.angle) * planet.data.orbitRadius;
            }
        });

        // Анимация астероидов
        this.asteroids.forEach(ast => {
            ast.userData.angle += ast.userData.orbitSpeed * this.timeScale;
            ast.position.x = Math.cos(ast.userData.angle) * ast.userData.orbitRadius;
            ast.position.z = Math.sin(ast.userData.angle) * ast.userData.orbitRadius;
            // Y не меняем — отвечает за толщину пояса
        });
        // Обновление частиц солнечного выброса (эмиттер)
        if (this.sunParticles && this.sunParticleData && this.sunParticlePositions) {
            const now = performance.now();
            const dt = ((now - this.lastTime) / 1000) * this.timeScale; // сек
            this.lastTime = now;

            const count = this.sunParticleData.length;
            for (let i = 0; i < count; i++) {
                const idx = i * 3;
                const d = this.sunParticleData[i];

                // Движение от центра
                this.sunParticlePositions[idx]     += d.vx * dt;
                this.sunParticlePositions[idx + 1] += d.vy * dt;
                this.sunParticlePositions[idx + 2] += d.vz * dt;

                d.life -= dt;

                // Если жизнь кончилась или сильно удалились — респавним внутри Солнца
                const dx = this.sunParticlePositions[idx]     - this.sun.position.x;
                const dy = this.sunParticlePositions[idx + 1] - this.sun.position.y;
                const dz = this.sunParticlePositions[idx + 2] - this.sun.position.z;
                const dist2 = dx*dx + dy*dy + dz*dz;
                const maxDist = d.sunRadius * 3.0; // предел, после которого частица пересоздается
                if (d.life <= 0 || dist2 > maxDist * maxDist) {
                    this._respawnSunParticle(i);
                }
            }

            // Обновляем буфер позиций
            this.sunParticles.geometry.attributes.position.needsUpdate = true;
        }

        this.renderer.render(this.scene, this.camera);
    }

    setupControls() {
        // Управление скоростью
        document.getElementById('speedUp').addEventListener('click', () => {
            this.timeScale *= 2;
        });

        document.getElementById('speedDown').addEventListener('click', () => {
            this.timeScale *= 0.5;
        });

        // Переключение орбит
        document.getElementById('toggleOrbits').addEventListener('click', (e) => {
            this.showOrbits = !this.showOrbits;
            e.target.textContent = `Орбиты: ${this.showOrbits ? 'ВКЛ' : 'ВЫКЛ'}`;
            this.toggleOrbitsVisibility();
        });

        // Переключение вращения
        document.getElementById('toggleRotation').addEventListener('click', (e) => {
            this.rotationEnabled = !this.rotationEnabled;
            e.target.textContent = `Вращение: ${this.rotationEnabled ? 'ВКЛ' : 'ВЫКЛ'}`;
        });

        // Управление камерой с помощью мыши
        this.setupMouseControls();

        // Клавиатура: +/- для зума, 1/2 — пресеты камеры
        document.addEventListener('keydown', (e) => {
            if (e.key === '+' || e.key === '=') {
                // Приблизить
                this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z - 10, this.minZoomZ, this.maxZoomZ);
            } else if (e.key === '-' || e.key === '_') {
                // Отдалить
                this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z + 10, this.minZoomZ, this.maxZoomZ);
            } else if (e.key === '1') {
                // Общий вид
                this.camera.position.set(0, 200, 400);
                this.camera.lookAt(this.scene.position);
            } else if (e.key === '2') {
                // Близкий вид
                this.camera.position.set(0, 80, 150);
                this.camera.lookAt(this.scene.position);
            }
        });
    }

    toggleOrbitsVisibility() {
        this.scene.children.forEach(child => {
            if (child instanceof THREE.Mesh && child.geometry instanceof THREE.RingGeometry) {
                child.visible = this.showOrbits;
            }
        });
    }

    setupMouseControls() {
        let isDragging = false;
        let previousMousePosition = { x: 0, y: 0 };
        
        this.renderer.domElement.addEventListener('mousedown', (e) => {
            isDragging = true;
        });
        
        this.renderer.domElement.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            const deltaMove = {
                x: e.offsetX - previousMousePosition.x,
                y: e.offsetY - previousMousePosition.y
            };
            
            // Вращение камеры вокруг сцены
            this.camera.position.x -= deltaMove.x * 0.5;
            this.camera.position.y += deltaMove.y * 0.5;
            this.camera.lookAt(this.scene.position);
            
            previousMousePosition = { x: e.offsetX, y: e.offsetY };
        });
        
        this.renderer.domElement.addEventListener('mouseup', () => {
            isDragging = false;
        });
        
        this.renderer.domElement.addEventListener('wheel', (e) => {
            e.preventDefault();
            const newZ = this.camera.position.z + e.deltaY * 0.1;
            this.camera.position.z = THREE.MathUtils.clamp(newZ, this.minZoomZ, this.maxZoomZ);
        });
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    createEllipticalOrbit(semiMajorAxis, eccentricity) {
        return (angle) => {
            const radius = semiMajorAxis * (1 - eccentricity * eccentricity) / 
                          (1 + eccentricity * Math.cos(angle));
            return {
                x: radius * Math.cos(angle),
                z: radius * Math.sin(angle) * Math.sqrt(1 - eccentricity * eccentricity)
            };
        };
    }
}

// Запуск системы при загрузке страницы
window.addEventListener('load', () => {
    // Сохраняем экземпляр в глобальную область, чтобы другие скрипты (cosmos.js) могли к нему обращаться
    window.solarSystem = new SolarSystem();
});