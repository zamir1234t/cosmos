(function () {
  function initWhenReady() {
    const ss = window.solarSystem;
    if (!ss || !ss.scene || !ss.camera || !ss.renderer) {
      requestAnimationFrame(initWhenReady);
      return;
    }

    const { scene, camera, renderer } = ss;

    // ---------- Background star dome (follows camera for infinite feel)
    function createBackgroundStars(count = 6000, radius = 6000) {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const r = radius;
        const x = r * Math.sin(phi) * Math.cos(theta);
        const y = r * Math.sin(phi) * Math.sin(theta);
        const z = r * Math.cos(phi);
        const idx = i * 3;
        positions[idx] = x;
        positions[idx + 1] = y;
        positions[idx + 2] = z;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 1.0,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const points = new THREE.Points(geometry, material);
      points.name = 'CosmosStarDome';
      return points;
    }

    const starDome = createBackgroundStars(6000, 6000);
    scene.add(starDome);

    // ---------- Interactive stars (clickable)
    const interactiveStars = [];
    const starGroup = new THREE.Group();
    starGroup.name = 'InteractiveStars';

    function randomStarColor() {
      const palette = [0xfff5c0, 0xffe4a6, 0xcfe7ff, 0xffffff, 0xffd1d1];
      return palette[Math.floor(Math.random() * palette.length)];
    }

    for (let i = 0; i < 60; i++) {
      const radius = THREE.MathUtils.lerp(8, 18, Math.random());
      const geom = new THREE.SphereGeometry(radius, 16, 16);
      const mat = new THREE.MeshBasicMaterial({ color: randomStarColor() });
      const star = new THREE.Mesh(geom, mat);
      const R = THREE.MathUtils.lerp(2200, 3500, Math.random());
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      star.position.set(
        R * Math.sin(phi) * Math.cos(theta),
        R * Math.sin(phi) * Math.sin(theta),
        R * Math.cos(phi)
      );
      star.userData = { radius };
      interactiveStars.push(star);
      starGroup.add(star);
    }
    scene.add(starGroup);

    // ---------- Raycasting for hover/click
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let hovered = null;

    function updateMouseNDC(event) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    }

    renderer.domElement.addEventListener('mousemove', (e) => {
      updateMouseNDC(e);
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveStars, false);
      const hit = intersects.length ? intersects[0].object : null;
      if (hit !== hovered) {
        if (hovered) hovered.scale.set(1, 1, 1);
        hovered = hit;
        if (hovered) hovered.scale.set(1.2, 1.2, 1.2);
        renderer.domElement.style.cursor = hovered ? 'pointer' : 'default';
      }
    });

    // ---------- Camera fly-to on click + burst effect
    let fly = {
      active: false,
      start: 0,
      duration: 2500,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      look: new THREE.Vector3(),
    };

    function easeInOutCubic(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    renderer.domElement.addEventListener('click', (e) => {
      updateMouseNDC(e);
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(interactiveStars, false);
      if (!intersects.length) return;

      const star = intersects[0].object;
      const dir = new THREE.Vector3().subVectors(star.position, camera.position).normalize();
      const stopDistance = star.userData.radius * 2 + 80;
      const targetPos = new THREE.Vector3().copy(star.position).addScaledVector(dir, -stopDistance);

      fly.active = true;
      fly.start = performance.now();
      fly.from.copy(camera.position);
      fly.to.copy(targetPos);
      fly.look.copy(star.position);

      createBurst(star.position, star.userData.radius, star.material.color.getHex());
    });

    // ---------- Burst particles on click
    const bursts = [];
    function createBurst(center, baseRadius, color) {
      const count = 500;
      const positions = new Float32Array(count * 3);
      const velocities = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const r = baseRadius * 0.6;
        const idx = i * 3;
        const x = r * Math.sin(phi) * Math.cos(theta);
        const y = r * Math.sin(phi) * Math.sin(theta);
        const z = r * Math.cos(phi);
        positions[idx] = center.x + x;
        positions[idx + 1] = center.y + y;
        positions[idx + 2] = center.z + z;

        const dir = new THREE.Vector3(x, y, z).normalize();
        const speed = THREE.MathUtils.lerp(60, 140, Math.random());
        velocities[idx] = dir.x * speed;
        velocities[idx + 1] = dir.y * speed;
        velocities[idx + 2] = dir.z * speed;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: color || 0xffeeaa,
        size: 1.6,
        sizeAttenuation: true,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const points = new THREE.Points(geometry, material);
      scene.add(points);
      bursts.push({ points, positions, velocities, life: 1.2, maxLife: 1.2, material });
    }

    // ---------- Cosmos update (no rendering here)
    function update() {
      requestAnimationFrame(update);

      // Move background to camera -> looks infinite
      starDome.position.copy(camera.position);

      // Subtle twinkle
      const t = performance.now() * 0.001;
      starDome.material.opacity = 0.85 + Math.sin(t * 0.7) * 0.05;

      // Smooth camera fly
      if (fly.active) {
        const now = performance.now();
        const u = Math.min(1, (now - fly.start) / fly.duration);
        const eased = easeInOutCubic(u);
        camera.position.lerpVectors(fly.from, fly.to, eased);
        camera.lookAt(fly.look);
        if (u >= 1) fly.active = false;
      }

      // Update bursts (position + fade)
      if (bursts.length) {
        const dt = 1 / 60; // approx; main render is in SolarSystem.animate()
        for (let b = bursts.length - 1; b >= 0; b--) {
          const burst = bursts[b];
          burst.life -= dt;
          const fade = Math.max(0, burst.life / burst.maxLife);
          burst.material.opacity = fade;

          const pos = burst.positions;
          const vel = burst.velocities;
          for (let i = 0; i < pos.length; i += 3) {
            pos[i] += vel[i] * dt;
            pos[i + 1] += vel[i + 1] * dt;
            pos[i + 2] += vel[i + 2] * dt;
          }
          burst.points.geometry.attributes.position.needsUpdate = true;

          if (burst.life <= 0) {
            scene.remove(burst.points);
            burst.points.geometry.dispose();
            burst.material.dispose();
            bursts.splice(b, 1);
          }
        }
      }
    }
    update();
  }

  if (document.readyState === 'complete') initWhenReady();
  else window.addEventListener('load', initWhenReady);
})();
