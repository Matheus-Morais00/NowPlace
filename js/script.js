const CONFIG = {
    API_BASE_URL: 'https://nowplace.onrender.com/api/posts',
    USER_KEY: 'nowplace_usuario_nome',
    POSTS_KEY: 'nowplace_posts',
    RADIUS_KM: 5000 
};


let appState = {
    usuario: null,
    currentLocation: { latitude: -23.5505, longitude: -46.6333 }, 
    photoLocation: null,
    photoAddress: null,
    environmentPhoto: null,
    selfiePhoto: null,
    cameraStreams: {
        environment: null,
        selfie: null
    },
    userCanSeeNows: false,
    lastPostTime: null,
    currentTab: 'discover',
    currentPage: 'explore',
    userPosts: []
};




document.addEventListener('DOMContentLoaded', () => {
    console.log('NowPlace iniciando...');

    
    let storedUser = localStorage.getItem(CONFIG.USER_KEY);
    if (storedUser && storedUser.trim() !== '') {
        appState.usuario = storedUser.trim();
        updateUserUI();
    } else {
        showWelcomeModal();
    }

    loadLocalPosts();
    initializeApp();
    startLocationUpdates();
});

function showWelcomeModal() {
    const modal = document.getElementById('welcome-modal');
    if (modal) {
        modal.style.display = 'flex';
    }
}

function submitUserName(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('user-name-input');
    if (!input || !input.value.trim()) return;

    const name = input.value.trim();
    appState.usuario = name;
    localStorage.setItem(CONFIG.USER_KEY, name);

    const modal = document.getElementById('welcome-modal');
    if (modal) modal.style.display = 'none';

    updateUserUI();
    checkUserEligibility();
}

function changeNamePrompt() {
    const newName = prompt('Digite seu novo nome de usuário:', appState.usuario || '');
    if (newName && newName.trim()) {
        appState.usuario = newName.trim();
        localStorage.setItem(CONFIG.USER_KEY, appState.usuario);
        updateUserUI();
        checkUserEligibility();
        renderProfilePhotos();
    }
}

function updateUserUI() {
    const name = appState.usuario || 'Usuário';

    const topName = document.getElementById('top-user-name');
    const profileName = document.getElementById('profile-username');
    const profileHandle = document.getElementById('profile-handle');
    const statPosts = document.getElementById('stat-posts');

    if (topName) topName.textContent = name;
    if (profileName) profileName.textContent = name;
    if (profileHandle) profileHandle.textContent = `@${name.toLowerCase().replace(/\s+/g, '')}`;
    if (statPosts) statPosts.textContent = appState.userPosts.length;
}

function initializeApp() {
    requestPermissions();
    checkUserEligibility();
}



function navigateTo(page) {
    console.log('Navegando para:', page);
    appState.currentPage = page;

    document.querySelectorAll('.nav-button').forEach(btn => btn.classList.remove('active'));
    const navBtn = document.getElementById(`nav-${page}`);
    if (navBtn) navBtn.classList.add('active');

    document.getElementById('page-explore').style.display = 'none';
    document.getElementById('page-profile').style.display = 'none';
    document.getElementById('header-explore').style.display = 'none';
    document.getElementById('header-profile').style.display = 'none';

    if (page === 'explore') {
        document.getElementById('page-explore').style.display = 'block';
        document.getElementById('header-explore').style.display = 'flex';
        renderFeed();
    } else if (page === 'profile') {
        document.getElementById('page-profile').style.display = 'block';
        document.getElementById('header-profile').style.display = 'flex';
        renderProfilePhotos();
        updateUserUI();
    } else if (page === 'create') {
        document.getElementById('page-explore').style.display = 'block';
        document.getElementById('header-explore').style.display = 'flex';
        openCreateModal();
    }
}


function switchTab(tab) {
    appState.currentTab = tab;
    document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`tab-${tab}`).classList.add('active');

    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    document.getElementById(`tab-${tab}-content`).classList.add('active');

    if (tab === 'discover') {
        renderFeed();
    }
}

function switchProfileTab(tab) {
    document.querySelectorAll('.profile-tab').forEach(t => t.classList.remove('active'));
    document.getElementById(`ptab-${tab}`).classList.add('active');

    document.getElementById('profile-grid-content').style.display = tab === 'grid' ? 'block' : 'none';
    document.getElementById('profile-map-content').style.display = tab === 'map' ? 'block' : 'none';
}


function openCreateModal() {
    if (!appState.usuario) {
        showWelcomeModal();
        return;
    }
    document.getElementById('create-modal').classList.add('show');
    document.getElementById('create-modal').style.display = 'flex';
    resetCapture();
    requestPermissions();
}

function closeCreateModal() {
    document.getElementById('create-modal').classList.remove('show');
    document.getElementById('create-modal').style.display = 'none';

    Object.keys(appState.cameraStreams).forEach(mode => {
        const stream = appState.cameraStreams[mode];
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        appState.cameraStreams[mode] = null;
    });

    resetCapture();
}

async function refreshLocationForCapture() {
    const fallbackLocation = appState.currentLocation || { latitude: -23.5505, longitude: -46.6333 };

    if (!('geolocation' in navigator)) {
        appState.photoLocation = fallbackLocation;
        return fallbackLocation;
    }

    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const loc = {
                    latitude: Number(position.coords.latitude),
                    longitude: Number(position.coords.longitude)
                };

                appState.currentLocation = loc;
                appState.photoLocation = loc;

                try {
                    appState.photoAddress = await fetchAddressFromCoordinates(loc.latitude, loc.longitude);
                } catch (e) {
                    console.warn('Erro ao atualizar endereço da foto:', e);
                    appState.photoAddress = appState.currentAddress || 'Localização atual';
                }

                resolve(loc);
            },
            () => {
                appState.photoLocation = fallbackLocation;
                resolve(fallbackLocation);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });
}

async function autoCaptureBothPhotos() {
    const captureBtn = document.getElementById('btn-capture-env');
    if (captureBtn) {
        captureBtn.disabled = true;
        captureBtn.textContent = 'Capturando Ambiente...';
    }

    await refreshLocationForCapture();

    
    await startCamera('environment', true);

    
    setTimeout(async () => {
        if (captureBtn) captureBtn.textContent = 'Capturando Selfie...';
        await refreshLocationForCapture();
        await startCamera('selfie', true);

        
        setTimeout(() => {
            const postBtn = document.getElementById('btn-post');
            if (postBtn) {
                postBtn.disabled = false;
                postBtn.textContent = 'Publicar Now';
            }
            if (captureBtn) {
                captureBtn.textContent = '✓ Fotos Capturadas';
            }
        }, 600);
    }, 1000);
}

async function startCamera(mode, shouldCapture = false) {
    try {
        const videoElement = document.getElementById(`${mode}-video`);
        if (!videoElement) return;

        if (appState.cameraStreams[mode]) {
            videoElement.srcObject = appState.cameraStreams[mode];
            videoElement.classList.add('active');
            await videoElement.play();

            if (shouldCapture) {
                setTimeout(async () => {
                    await capturePhoto(mode, appState.cameraStreams[mode]);
                }, 400);
            }
            return;
        }

        const constraints = {
            video: {
                facingMode: mode === 'selfie' ? 'user' : 'environment',
                width: { ideal: 800 },
                height: { ideal: 600 }
            },
            audio: false
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        appState.cameraStreams[mode] = stream;

        videoElement.srcObject = stream;
        videoElement.classList.add('active');
        await videoElement.play();

        if (shouldCapture) {
            setTimeout(async () => {
                await capturePhoto(mode, stream);
            }, 400);
        }
    } catch (error) {
        console.error(`Erro ao acessar câmera (${mode}):`, error);
        simulatePhotoCapture(mode);
    }
}

function simulatePhotoCapture(mode) {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 450;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = mode === 'environment' ? '#007AFF' : '#5856D6';
    ctx.fillRect(0, 0, 600, 450);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mode === 'environment' ? 'Foto do Ambiente' : `Selfie de ${appState.usuario || 'Usuário'}`, 300, 225);

    const imageData = canvas.toDataURL('image/jpeg', 0.7);

    if (mode === 'environment') {
        appState.environmentPhoto = imageData;
    } else {
        appState.selfiePhoto = imageData;
    }

    showPhotoPreview(mode, imageData);
}

async function capturePhoto(mode, stream) {
    const preciseLocation = await refreshLocationForCapture();
    appState.photoLocation = preciseLocation;

    const videoElement = document.getElementById(`${mode}-video`);
    const canvas = document.getElementById(`${mode}-canvas`);

    if (!videoElement || !canvas) {
        simulatePhotoCapture(mode);
        return;
    }

    const context = canvas.getContext('2d');
    canvas.width = 600;
    canvas.height = 450;
    context.drawImage(videoElement, 0, 0, 600, 450);

    const imageData = canvas.toDataURL('image/jpeg', 0.7);

    if (mode === 'environment') {
        appState.environmentPhoto = imageData;
    } else if (mode === 'selfie') {
        appState.selfiePhoto = imageData;
    }

    showPhotoPreview(mode, imageData);

    if (stream) {
        appState.cameraStreams[mode] = stream;
    }
    videoElement.classList.remove('active');
    videoElement.srcObject = null;
}

function showPhotoPreview(mode, imageData) {
    const imgElement = document.getElementById(`${mode}-photo`);
    const previewElement = document.getElementById(`${mode === 'environment' ? 'env' : 'selfie'}-preview`);

    if (imgElement) {
        imgElement.src = imageData;
        imgElement.style.display = 'block';
    }
    if (previewElement) {
        previewElement.style.display = 'flex';
    }
}

function resetCapture() {
    appState.environmentPhoto = null;
    appState.selfiePhoto = null;
    appState.photoLocation = null;
    appState.photoAddress = null;

    const modes = ['environment', 'selfie'];
    modes.forEach(mode => {
        const photoEl = document.getElementById(`${mode}-photo`);
        const videoEl = document.getElementById(`${mode}-video`);
        const previewEl = document.getElementById(`${mode === 'environment' ? 'env' : 'selfie'}-preview`);

        if (photoEl) photoEl.style.display = 'none';
        if (videoEl) videoEl.style.display = 'none';
        if (previewEl) previewEl.style.display = 'none';
    });

    const captureBtn = document.getElementById('btn-capture-env');
    if (captureBtn) {
        captureBtn.disabled = false;
        captureBtn.textContent = 'Tirar Foto (Automático)';
    }

    const postBtn = document.getElementById('btn-post');
    if (postBtn) {
        postBtn.disabled = true;
        postBtn.textContent = 'Publicar Now';
    }

    const captionInput = document.getElementById('post-caption');
    if (captionInput) captionInput.value = '';
}



async function requestPermissions() {
    updateLocationDisplay('Obtendo localização...');

    if (window.location.protocol === 'file:') {
        console.warn('A página está aberta como arquivo local (file://). A geolocalização real pode falhar por CORS/segurança do navegador. Use localhost ou HTTPS para obter a localização exata.');
    }

    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = Number(position.coords.latitude);
                const lng = Number(position.coords.longitude);

                appState.currentLocation = { latitude: lat, longitude: lng };
                await fetchAddressFromCoordinates(lat, lng);
            },
            async (error) => {
                console.warn('GPS indisponível/negado, usando padrão local:', error.message);
                await detectFallbackLocation();
            },
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        );
    } else {
        await detectFallbackLocation();
    }
}

async function detectFallbackLocation() {
    
    appState.currentLocation = { latitude: -22.5761, longitude: -44.9667 };
    appState.currentAddress = 'Cruzeiro, SP';
    updateLocationDisplay('Cruzeiro, SP');
    return appState.currentLocation;
}

function startLocationUpdates() {
    if ('geolocation' in navigator) {
        navigator.geolocation.watchPosition(
            (position) => {
                appState.currentLocation = {
                    latitude: Number(position.coords.latitude),
                    longitude: Number(position.coords.longitude)
                };
            },
            (error) => {
                console.warn('Erro watchPosition:', error.message);
            },
            { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
        );
    }
}

async function fetchAddressFromCoordinates(lat, lng) {
    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
            headers: { 'Accept-Language': 'pt-BR,pt;q=0.9' }
        });
        if (response.ok) {
            const data = await response.json();
            const addr = data.address || {};
            
            const place = addr.amenity || addr.school || addr.building || addr.road || addr.suburb || '';
            const city = addr.city || addr.town || addr.municipality || addr.village || addr.county || '';
            const state = addr.state ? addr.state.replace('São Paulo', 'SP') : 'SP';

            let parts = [];
            if (place) parts.push(place);
            if (city && city !== place) parts.push(city);
            if (state && state !== city) parts.push(state);

            const formatted = parts.length > 0 ? parts.join(', ') : (data.display_name ? data.display_name.split(',').slice(0, 3).join(',') : 'Localização Atual');
            
            appState.currentAddress = formatted;
            updateLocationDisplay(formatted);
            return formatted;
        }
    } catch (e) {
        console.warn('Erro geocodificação nominatim:', e);
    }
    
    const coordStr = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    appState.currentAddress = coordStr;
    updateLocationDisplay(coordStr);
    return coordStr;
}

async function editLocationPrompt() {
    const current = appState.currentAddress || 'Cruzeiro, SP';
    const input = prompt('Digite seu local ou cidade (ex: SENAI Cruzeiro ou Cruzeiro, SP):', current);
    
    if (input && input.trim()) {
        const query = input.trim();
        updateLocationDisplay('Buscando ' + query + '...');

        try {
            const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&addressdetails=1`, {
                headers: { 'Accept-Language': 'pt-BR,pt;q=0.9' }
            });

            if (res.ok) {
                const data = await res.json();
                if (data && data.length > 0) {
                    const item = data[0];
                    appState.currentLocation = {
                        latitude: Number(item.lat),
                        longitude: Number(item.lon)
                    };
                    appState.currentAddress = query;
                    updateLocationDisplay(query);
                    return;
                }
            }
        } catch (e) {
            console.warn('Erro na busca de local:', e);
        }

        appState.currentAddress = query;
        updateLocationDisplay(query);
    }
}

function updateLocationDisplay(text) {
    const element = document.getElementById('location-display');
    if (element) element.textContent = text;
}


function loadLocalPosts() {
    try {
        const stored = localStorage.getItem(CONFIG.POSTS_KEY);
        if (stored) {
            appState.userPosts = JSON.parse(stored);
        }
    } catch (e) {
        console.error('Erro ao carregar posts locais:', e);
        appState.userPosts = [];
    }
}

function saveLocalPost(postData) {
    appState.userPosts.unshift(postData);
    try {
        localStorage.setItem(CONFIG.POSTS_KEY, JSON.stringify(appState.userPosts));
    } catch (e) {
        console.error('Erro ao salvar post local:', e);
    }
}


function renderProfilePhotos() {
    const grid = document.getElementById('profile-photos-grid');
    const emptyState = document.getElementById('profile-empty');

    if (!grid) return;

    if (appState.userPosts.length === 0) {
        grid.innerHTML = '';
        if (emptyState) emptyState.style.display = 'block';
        return;
    }

    if (emptyState) emptyState.style.display = 'none';

    grid.innerHTML = appState.userPosts.map((post, index) => `
        <div class="profile-photo-item" onclick="openPhotoViewer(${index})">
            <img src="${post.fotoAmbiente}" alt="Now ${index + 1}" loading="lazy">
            <div class="photo-overlay">
                <span class="photo-overlay-text">${formatDate(post.criadoEm)}</span>
            </div>
        </div>
    `).join('');
}

function formatDate(dateStr) {
    try {
        const d = new Date(dateStr);
        return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    } catch (e) {
        return '';
    }
}

function openPhotoViewer(index) {
    const post = appState.userPosts[index];
    if (!post) return;

    const modal = document.getElementById('photo-viewer-modal');
    const envPhoto = document.getElementById('viewer-env-photo');
    const selfiePhoto = document.getElementById('viewer-selfie-photo');
    const caption = document.getElementById('viewer-caption');
    const date = document.getElementById('viewer-date');
    const location = document.getElementById('viewer-location');

    if (envPhoto) envPhoto.src = post.fotoAmbiente;
    if (selfiePhoto) selfiePhoto.src = post.fotoSelfie;
    if (caption) caption.textContent = post.legenda || '';
    if (date) date.textContent = formatDate(post.criadoEm);
    if (location) location.textContent = post.endereco || `Localização: ${post.lat?.toFixed(4)}, ${post.lng?.toFixed(4)}`;

    modal.style.display = 'flex';
    modal.classList.add('show');
}

function closePhotoViewer() {
    const modal = document.getElementById('photo-viewer-modal');
    modal.classList.remove('show');
    modal.style.display = 'none';
}


async function publishNow() {
    if (!appState.environmentPhoto || !appState.selfiePhoto) {
        alert('Por favor, capture as fotos primeiro.');
        return;
    }

    const postBtn = document.getElementById('btn-post');
    postBtn.disabled = true;
    postBtn.textContent = 'Publicando...';

    const captionInput = document.getElementById('post-caption');
    const legenda = captionInput ? captionInput.value.trim() : 'Aqui e agora!';
    const loc = appState.photoLocation || appState.currentLocation || { latitude: -23.5505, longitude: -46.6333 };

    const payload = {
        usuario: appState.usuario || 'Usuário',
        fotoAmbiente: appState.environmentPhoto,
        fotoSelfie: appState.selfiePhoto,
        lat: Number(loc.latitude),
        lng: Number(loc.longitude),
        legenda: legenda || 'Aqui e agora!',
        endereco: appState.photoAddress || appState.currentAddress || 'Localização atual'
    };

    const resolvedAddress = appState.photoAddress || appState.currentAddress || 'Cruzeiro, SP';

    let apiSuccess = false;
    let newPost = {
        ...payload,
        endereco: resolvedAddress,
        criadoEm: new Date().toISOString(),
        id: 'local_' + Date.now()
    };

    try {
        const response = await fetch(CONFIG.API_BASE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (response.ok) {
            const data = await response.json();
            if (data.id) newPost.id = data.id;
            if (data.criadoEm) newPost.criadoEm = data.criadoEm;
            if (data.endereco) newPost.endereco = data.endereco;
            apiSuccess = true;
        } else {
            console.warn('Erro ao postar na API:', response.status);
        }
    } catch (error) {
        console.error('Erro na API:', error);
    }

    saveLocalPost(newPost);
    appState.userCanSeeNows = true;

    resetCapture();
    closeCreateModal();
    updateUserUI();

   
    await renderFeed();

    if (apiSuccess) {
        alert(`Now publicado com sucesso por ${appState.usuario}!`);
    } else {
        alert(`Now publicado por ${appState.usuario}! (Modo local ativado)`);
    }
}


async function checkUserEligibility() {
    if (!appState.usuario) return;

    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/status/${encodeURIComponent(appState.usuario)}`);
        if (response.ok) {
            const data = await response.json();
            appState.userCanSeeNows = !!data.liberado;
            appState.lastPostTime = data.ultimoPostEm;
        } else {
            appState.userCanSeeNows = appState.userPosts.length > 0;
        }
    } catch (error) {
        console.error('Erro ao checar status:', error);
        appState.userCanSeeNows = appState.userPosts.length > 0;
    }

    if (appState.currentTab === 'discover') {
        renderFeed();
    }
}

async function renderFeed() {
    const feedContainer = document.getElementById('feed-container');
    if (!feedContainer) return;

    if (!appState.usuario) {
        showWelcomeModal();
        return;
    }

    feedContainer.innerHTML = `
        <div class="empty-state">
            <p>Carregando publicações da comunidade...</p>
        </div>
    `;

    const loc = appState.currentLocation || { latitude: -23.5505, longitude: -46.6333 };

    try {
        const params = new URLSearchParams({
            usuario: appState.usuario,
            lat: String(loc.latitude),
            lng: String(loc.longitude),
            raioKm: String(CONFIG.RADIUS_KM)
        });

        const response = await fetch(`${CONFIG.API_BASE_URL}?${params}`);

        
        if (response.status === 403) {
            const errData = await response.json();
            appState.userCanSeeNows = false;

            
            if (appState.userPosts.length > 0) {
                feedContainer.innerHTML = `
                    <div style="background: #FFF3CD; color: #856404; padding: 12px; border-radius: 8px; margin-bottom: 16px; text-align: center; font-size: 0.9rem;">
                        Publicação registrada! As fotos da comunidade aparecerão aqui assim que a API processar seu post.
                    </div>
                ` + appState.userPosts.map((now, index) => createNowCard(now, index)).join('');
                setupCardInteractions();
            } else {
                feedContainer.innerHTML = `
                    <div class="empty-state">
                        <p>Você precisa publicar um Now nas últimas 24h para desbloquear as fotos de outras pessoas!</p>
                        <button onclick="navigateTo('create')" style="margin-top: 12px; background: #007AFF; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer;">
                            Criar meu primeiro Now
                        </button>
                    </div>
                `;
            }
            return;
        }

        if (!response.ok) {
            throw new Error(`Erro na busca: ${response.status}`);
        }

        const apiPosts = await response.json();

        const combinedPosts = [...appState.userPosts];
        if (Array.isArray(apiPosts)) {
            apiPosts.forEach(p => {
                if (!combinedPosts.find(item => item.id === p.id)) {
                    combinedPosts.push(p);
                }
            });
        }

        if (combinedPosts.length === 0) {
            feedContainer.innerHTML = `
                <div class="empty-state">
                    <p>Nenhum Now próximo nas últimas 24 horas. Seja o primeiro a publicar!</p>
                </div>
            `;
            return;
        }

        feedContainer.innerHTML = combinedPosts.map((now, index) => createNowCard(now, index)).join('');
        setupCardInteractions();

    } catch (error) {
        console.error('Erro ao carregar feed:', error);
        if (appState.userPosts.length > 0) {
            feedContainer.innerHTML = appState.userPosts.map((now, index) => createNowCard(now, index)).join('');
            setupCardInteractions();
        } else {
            feedContainer.innerHTML = `
                <div class="empty-state">
                    <p>Nenhuma publicação encontrada no momento. Publique seu primeiro Now!</p>
                </div>
            `;
        }
    }
}

function createNowCard(now, index) {
    const postTime = new Date(now.criadoEm || Date.now());
    const timeAgo = getTimeAgo(postTime);
    const postUser = now.usuario || 'Usuário';

    return `
        <div class="now-card" data-now-id="${now.id || index}">
            <div class="now-card-header">
                <div class="now-card-profile">
                    <div class="now-card-avatar">👤</div>
                    <div class="now-card-user-info">
                        <h3>${postUser}</h3>
                        <div class="now-card-meta">${timeAgo}</div>
                    </div>
                </div>
                <button class="now-card-menu">⋮</button>
            </div>
            
            <div class="now-card-location">
                <span class="location-chip">
                    ${now.endereco || 'São Paulo, SP'}
                </span>
            </div>

            <div class="now-card-photos">
                <img class="photo-layer" src="${now.fotoAmbiente}" alt="Ambiente">
                <img class="photo-layer hidden" src="${now.fotoSelfie}" alt="Selfie">
                <div class="selfie-corner" data-draggable="true">
                    <img src="${now.fotoSelfie}" alt="Selfie">
                    <div class="selfie-corner-label">Selfie</div>
                </div>
            </div>

            <div class="now-card-content">
                <p class="now-card-caption">${now.legenda || ''}</p>
            </div>

            <div class="now-card-actions">
                <div class="action-group">
                    <button class="action-button">Curtir (0)</button>
                    <button class="action-button">Comentar (0)</button>
                </div>
            </div>
        </div>
    `;
}

function setupCardInteractions() {
    const selfieCorners = document.querySelectorAll('.selfie-corner');
    selfieCorners.forEach(corner => {
        makeDraggable(corner);
    });

    const photoCards = document.querySelectorAll('.now-card-photos');
    photoCards.forEach(card => {
        card.addEventListener('click', (e) => {
            if (!e.target.closest('.selfie-corner') && card.dataset.wasDragging !== 'true') {
                const photos = card.querySelectorAll('.photo-layer');
                photos.forEach(photo => photo.classList.toggle('hidden'));
            }
            card.dataset.wasDragging = 'false';
        });
    });
}

function makeDraggable(element) {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let initialLeft = 0;
    let initialTop = 0;

    const parent = element.parentElement;

    function onPointerDown(e) {
        e.preventDefault();
        e.stopPropagation();

        isDragging = true;
        if (parent) parent.dataset.wasDragging = 'false';

        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

        startX = clientX;
        startY = clientY;

        const rect = element.getBoundingClientRect();
        const parentRect = parent.getBoundingClientRect();

        initialLeft = rect.left - parentRect.left;
        initialTop = rect.top - parentRect.top;

        element.style.bottom = 'auto';
        element.style.right = 'auto';
        element.style.left = `${initialLeft}px`;
        element.style.top = `${initialTop}px`;
        element.style.cursor = 'grabbing';

        if (e.type.startsWith('touch')) {
            window.addEventListener('touchmove', onPointerMove, { passive: false });
            window.addEventListener('touchend', onPointerUp);
        } else {
            window.addEventListener('mousemove', onPointerMove);
            window.addEventListener('mouseup', onPointerUp);
        }
    }

    function onPointerMove(e) {
        if (!isDragging) return;

        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

        const deltaX = clientX - startX;
        const deltaY = clientY - startY;

        if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
            if (parent) parent.dataset.wasDragging = 'true';
        }

        const parentRect = parent.getBoundingClientRect();
        const elemWidth = element.offsetWidth;
        const elemHeight = element.offsetHeight;

        let newLeft = initialLeft + deltaX;
        let newTop = initialTop + deltaY;

        
        newLeft = Math.max(0, Math.min(newLeft, parentRect.width - elemWidth));
        newTop = Math.max(0, Math.min(newTop, parentRect.height - elemHeight));

        element.style.left = `${newLeft}px`;
        element.style.top = `${newTop}px`;

        if (e.cancelable) e.preventDefault();
    }

    function onPointerUp() {
        if (!isDragging) return;
        isDragging = false;
        element.style.cursor = 'grab';

        window.removeEventListener('mousemove', onPointerMove);
        window.removeEventListener('mouseup', onPointerUp);
        window.removeEventListener('touchmove', onPointerMove);
        window.removeEventListener('touchend', onPointerUp);
    }

    element.addEventListener('mousedown', onPointerDown);
    element.addEventListener('touchstart', onPointerDown, { passive: false });
}

function getTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (isNaN(seconds) || seconds < 60) return 'agora';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m atrás`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h atrás`;
    return `${Math.floor(seconds / 86400)}d atrás`;
}
