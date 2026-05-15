const CLEF_API = "2d15afec0cef5a029f0e0403a08198ef";
const joursSemaine = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

const tempsEl        = document.querySelector(".temps");
const temperatureEl  = document.querySelector(".temperature");
const localisationEl = document.querySelector(".localisation");
const logoMeteo      = document.querySelector(".logo-meteo");
const overlay        = document.querySelector(".overlay");

// Création des blocs prévisions
function creerBlocs(nb = 7, classe = "bloc-h") {
  const conteneur = document.querySelector(
    classe === "bloc-h" ? ".heure-bloc-prevision" : ".jour-prevision-bloc"
  );
  conteneur.innerHTML = "";
  for (let i = 0; i < nb; i++) {
    conteneur.innerHTML += `
      <div class="${classe}">
        <p class="${classe === "bloc-h" ? "heure-nom-prevision" : "jour-prevision-nom"}"></p>
        <img class="icone-petite" src="" alt="icône météo">
        <p class="${classe === "bloc-h" ? "heure-prevision-valeur" : "jour-prevision-temp"}"></p>
      </div>
    `;
  }
}

// Fonction icônes – chemin CORRECT (à adapter si ton HTML est dans un sous-dossier)
function getIcone(iconCode) {
  const estJour = iconCode.endsWith("d");
  const dossier = estJour ? "jour" : "nuit";
  const chemin = `res/${dossier}/${iconCode}.svg`;   // ← ICI le chemin fixe (supprime ../meteo/)

  console.log(`Tentative icône : ${iconCode} → ${chemin}`);

  // Fallback simple et efficace
  const img = new Image();
  img.src = chemin;
  img.onerror = () => {
    const fallback = estJour ? "res/jour/03d.svg" : "res/nuit/04n.svg";
    console.warn(`Icône manquante : ${chemin} → fallback ${fallback}`);
    // Remplace toutes les img qui pointaient vers ce chemin raté
    document.querySelectorAll(`img[src="${chemin}"]`).forEach(el => {
      el.src = fallback;
    });
  };

  return chemin;
}

// Démarrage
function start() {
  creerBlocs(7, "bloc-h");
  creerBlocs(7, "bloc-j");   // 7 jours mais souvent 5-6 arrivent
  const blocsH = document.querySelectorAll(".bloc-h");
  const blocsJ = document.querySelectorAll(".bloc-j");

  if (!navigator.geolocation) {
    localisationEl.textContent = "Géolocalisation non supportée";
    overlay.classList.remove("loading");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    pos => charger(pos.coords.latitude, pos.coords.longitude, blocsH, blocsJ),
    () => {
      localisationEl.textContent = "Position refusée – essaie manuellement";
      overlay.classList.remove("loading");
    }
  );
}

async function charger(lat, lon, blocsH, blocsJ) {
  try {
    // Météo actuelle
    const resA = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&lang=fr&appid=${CLEF_API}`
    );
    if (!resA.ok) throw new Error(`Erreur actuelle : ${resA.status}`);
    const actuel = await resA.json();

    // Prévisions (3h par slot)
    const resP = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&lang=fr&appid=${CLEF_API}`
    );
    if (!resP.ok) throw new Error(`Erreur prévisions : ${resP.status}`);
    const previ = await resP.json();

    // Affichage actuel
    tempsEl.textContent = actuel.weather[0].description;
    temperatureEl.textContent = Math.round(actuel.main.temp) + "°C";
    localisationEl.textContent = actuel.name;
    logoMeteo.src = getIcone(actuel.weather[0].icon);

    // ───────────────────────────────────────
    // HEURES : on commence par le slot le plus proche de maintenant
    // ───────────────────────────────────────
    const maintenant = new Date();
    const hActuelle = maintenant.getHours();

    blocsH.forEach((b, i) => {
      const slot = previ.list[i];
      if (slot) {
        const dateSlot = new Date(slot.dt * 1000);
        let label = dateSlot.getHours() + "h";

        // Si premier slot très proche → "Maintenant"
        if (i === 0 && Math.abs(dateSlot.getTime() - maintenant.getTime()) < 3 * 3600 * 1000) {
          label = "Maintenant";
        }

        b.querySelector(".heure-nom-prevision").textContent = label;
        b.querySelector(".heure-prevision-valeur").textContent = Math.round(slot.main.temp) + "°C";
        b.querySelector(".icone-petite").src = getIcone(slot.weather[0].icon);
      }
    });

    // ───────────────────────────────────────
    // JOURS : min/max + icône la plus représentative (souvent midi)
    // ───────────────────────────────────────
    let joursMap = {};
    previ.list.forEach(slot => {
      const d = new Date(slot.dt * 1000);
      const jourKey = d.toISOString().split('T')[0]; // YYYY-MM-DD

      if (!joursMap[jourKey]) {
        joursMap[jourKey] = {
          min: slot.main.temp,
          max: slot.main.temp,
          icon: slot.weather[0].icon,
          meilleurHeure: d.getHours(),
          dt: slot.dt
        };
      } else {
        joursMap[jourKey].min = Math.min(joursMap[jourKey].min, slot.main.temp);
        joursMap[jourKey].max = Math.max(joursMap[jourKey].max, slot.main.temp);

        // Préfère icône autour de 12h-15h (plus "représentative" de la journée)
        const h = d.getHours();
        if (Math.abs(h - 13) < Math.abs(joursMap[jourKey].meilleurHeure - 13)) {
          joursMap[jourKey].icon = slot.weather[0].icon;
          joursMap[jourKey].meilleurHeure = h;
        }
      }
    });

    // Remplir les blocs jours (on saute aujourd'hui si déjà affiché en actuel)
    let idx = 0;
    for (const key in joursMap) {
      const data = joursMap[key];
      const d = new Date(data.dt * 1000);
      // Option : sauter aujourd'hui si tu préfères
      // if (d.toDateString() === new Date().toDateString()) continue;

      if (idx < blocsJ.length) {
        blocsJ[idx].querySelector(".jour-prevision-nom").textContent = joursSemaine[d.getDay()];
        blocsJ[idx].querySelector(".jour-prevision-temp").textContent =
          Math.round(data.min) + " → " + Math.round(data.max) + "°C";
        blocsJ[idx].querySelector(".icone-petite").src = getIcone(data.icon);
        idx++;
      }
    }

    console.log("Météo chargée pour", actuel.name, "– temp actuelle:", actuel.main.temp);
  } catch (e) {
    console.error("Erreur chargement :", e);
    localisationEl.textContent = "Erreur API – vérifie ta clé ou connexion";
  } finally {
    overlay.classList.remove("loading");
  }
}

start();