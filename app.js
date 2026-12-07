
// ==========================================
// ZENVWEATHER — ZENVORT Technologies
// Погода, пошук міст, обране та карта України
// MapLibre GL JS + Open-Meteo
// ==========================================

// ---------- HTML ЕЛЕМЕНТИ ----------

const citySearch = document.getElementById("citySearch");
const searchButton = document.getElementById("searchButton");
const searchStatus = document.getElementById("searchStatus");
const searchResults = document.getElementById("searchResults");

const weatherSection = document.getElementById("weatherSection");
const locationName = document.getElementById("locationName");
const weatherDescription = document.getElementById("weatherDescription");
const temperature = document.getElementById("temperature");
const feelsLike = document.getElementById("feelsLike");
const windSpeed = document.getElementById("windSpeed");
const humidity = document.getElementById("humidity");
const forecastList = document.getElementById("forecastList");

const favoritesList = document.getElementById("favoritesList");
const favoriteButton = document.getElementById("favoriteButton");

const searchPanel = document.getElementById("searchPanel");
const mapPanel = document.getElementById("mapPanel");
const searchTabButton = document.getElementById("searchTabButton");
const mapTabButton = document.getElementById("mapTabButton");
const mapStatus = document.getElementById("mapStatus");

// ---------- ЗМІННІ ----------

let selectedPlace = null;
let favorites = [];
let map = null;
let mapMarker = null;
let mapInitialized = false;

const FAVORITES_KEY = "zenvWeatherFavorites";

// ---------- ОПИС ПОГОДИ ----------

const weatherDescriptions = {
  0: ["☀️", "Ясно"],
  1: ["🌤️", "Переважно ясно"],
  2: ["⛅", "Мінлива хмарність"],
  3: ["☁️", "Хмарно"],
  45: ["🌫️", "Туман"],
  48: ["🌫️", "Іній та туман"],
  51: ["🌦️", "Легка мряка"],
  53: ["🌦️", "Мряка"],
  55: ["🌧️", "Сильна мряка"],
  56: ["🌧️", "Крижана мряка"],
  57: ["🌧️", "Сильна крижана мряка"],
  61: ["🌧️", "Невеликий дощ"],
  63: ["🌧️", "Дощ"],
  65: ["🌧️", "Сильний дощ"],
  66: ["🌧️", "Крижаний дощ"],
  67: ["🌧️", "Сильний крижаний дощ"],
  71: ["🌨️", "Невеликий сніг"],
  73: ["❄️", "Сніг"],
  75: ["❄️", "Сильний сніг"],
  77: ["🌨️", "Снігові зерна"],
  80: ["🌦️", "Короткочасний дощ"],
  81: ["🌧️", "Зливи"],
  82: ["⛈️", "Сильні зливи"],
  85: ["🌨️", "Снігопад"],
  86: ["❄️", "Сильний снігопад"],
  95: ["⛈️", "Гроза"],
  96: ["⛈️", "Гроза з градом"],
  99: ["⛈️", "Сильна гроза з градом"]
};

function getWeatherDescription(code) {
  return weatherDescriptions[code] || ["🌡️", "Невідома погода"];
}

// ---------- ДОПОМІЖНІ ФУНКЦІЇ ----------

function transliterateUkrainian(text) {
  const map = {
    а: "a", б: "b", в: "v", г: "h", ґ: "g",
    д: "d", е: "e", є: "ye", ж: "zh", з: "z",
    и: "y", і: "i", ї: "yi", й: "y", к: "k",
    л: "l", м: "m", н: "n", о: "o", п: "p",
    р: "r", с: "s", т: "t", у: "u", ф: "f",
    х: "kh", ц: "ts", ч: "ch", ш: "sh",
    щ: "shch", ю: "yu", я: "ya",
    ь: "", "'": ""
  };

  return text
    .toLowerCase()
    .split("")
    .map(char => map[char] ?? char)
    .join("");
}

function getPlaceDescription(place) {
  return [place.name, place.admin1]
    .filter(Boolean)
    .join(", ");
}

function showStatus(element, message) {
  if (element) {
    element.textContent = message;
  }
}

// ---------- ПОШУК НАСЕЛЕНИХ ПУНКТІВ ----------

async function searchCities() {
  const query = citySearch.value.trim();

  if (query.length < 2) {
    showStatus(searchStatus, "Введи щонайменше 2 символи.");
    searchResults.innerHTML = "";
    return;
  }

  searchButton.disabled = true;
  showStatus(searchStatus, "Шукаємо населений пункт...");
  searchResults.innerHTML = "";

  try {
    const queries = [query];
    const translated = transliterateUkrainian(query);

    if (translated.toLowerCase() !== query.toLowerCase()) {
      queries.push(translated);
    }

    let allResults = [];

    for (const searchQuery of queries) {
      const url =
        "https://geocoding-api.open-meteo.com/v1/search?" +
        new URLSearchParams({
          name: searchQuery,
          count: "20",
          language: "uk",
          format: "json"
        });

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Помилка пошуку.");
      }

      const data = await response.json();

      const ukrainianPlaces = (data.results || []).filter(
        place => place.country_code === "UA"
      );

      allResults.push(...ukrainianPlaces);
    }

    // Прибираємо дублікати
    const uniqueResults = Array.from(
      new Map(
        allResults.map(place => [
          `${place.latitude},${place.longitude}`,
          place
        ])
      ).values()
    );

    if (uniqueResults.length === 0) {
      showStatus(
        searchStatus,
        "Нічого не знайдено. Спробуй іншу назву."
      );
      return;
    }

    showStatus(
      searchStatus,
      `Знайдено населених пунктів: ${uniqueResults.length}`
    );

    uniqueResults.forEach(place => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "search-result-item";
      button.textContent = `📍 ${getPlaceDescription(place)}`;

      button.addEventListener("click", () => {
        loadWeather(place);
      });

      searchResults.appendChild(button);
    });

  } catch (error) {
    console.error(error);
    showStatus(
      searchStatus,
      "Не вдалося виконати пошук. Перевір інтернет."
    );
  } finally {
    searchButton.disabled = false;
  }
}

// ---------- ЗАВАНТАЖЕННЯ ПОГОДИ ----------

async function loadWeather(place) {
  if (!place || !place.latitude || !place.longitude) {
    return;
  }

  selectedPlace = place;

  showStatus(searchStatus, "Завантажуємо погоду...");
  showStatus(mapStatus, "Завантажуємо погоду для вибраного місця...");

  try {
    const url =
      "https://api.open-meteo.com/v1/forecast?" +
      new URLSearchParams({
        latitude: place.latitude,
        longitude: place.longitude,
        current: [
          "temperature_2m",
          "relative_humidity_2m",
          "apparent_temperature",
          "weather_code",
          "wind_speed_10m"
        ].join(","),
        daily: [
          "weather_code",
          "temperature_2m_max",
          "temperature_2m_min",
          "precipitation_probability_max"
        ].join(","),
        timezone: "auto",
        forecast_days: "7"
      });

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Не вдалося отримати прогноз.");
    }

    const data = await response.json();

    showWeather(place, data);

    weatherSection.classList.remove("hidden");

    updateFavoriteButton();
    showStatus(searchStatus, "Погоду успішно завантажено!");
    showStatus(mapStatus, `Погода: ${getPlaceDescription(place)}`);

  } catch (error) {
    console.error(error);
    showStatus(searchStatus, "Не вдалося завантажити погоду.");
    showStatus(mapStatus, "Не вдалося завантажити погоду.");
  }
}

// ---------- ВІДОБРАЖЕННЯ ПОГОДИ ----------

function showWeather(place, data) {
  const current = data.current;
  const daily = data.daily;

  const description = getWeatherDescription(current.weather_code);

  locationName.textContent = getPlaceDescription(place);
  weatherDescription.textContent =
    `${description[0]} ${description[1]}`;

  temperature.textContent =
    `${Math.round(current.temperature_2m)}°`;

  feelsLike.textContent =
    `${Math.round(current.apparent_temperature)}°`;

  windSpeed.textContent =
    `${Math.round(current.wind_speed_10m)} км/год`;

  humidity.textContent =
    `${current.relative_humidity_2m}%`;

  forecastList.innerHTML = "";

  const weekdayNames = [
    "Неділя", "Понеділок", "Вівторок",
    "Середа", "Четвер", "П'ятниця", "Субота"
  ];

  daily.time.forEach((date, index) => {
    const day = new Date(`${date}T12:00:00`);
    const weather = getWeatherDescription(
      daily.weather_code[index]
    );

    const card = document.createElement("div");
    card.className = "forecast-card";

    const dayName = document.createElement("div");
    dayName.textContent = index === 0
      ? "Сьогодні"
      : weekdayNames[day.getDay()];

    const icon = document.createElement("div");
    icon.textContent = weather[0];

    const descriptionText = document.createElement("div");
    descriptionText.textContent = weather[1];

    const temperatures = document.createElement("div");
    temperatures.textContent =
      `${Math.round(daily.temperature_2m_max[index])}° / ` +
      `${Math.round(daily.temperature_2m_min[index])}°`;

    const rain = document.createElement("div");
    rain.textContent =
      `Опади: ${daily.precipitation_probability_max[index] ?? 0}%`;

    card.append(
      dayName,
      icon,
      descriptionText,
      temperatures,
      rain
    );

    forecastList.appendChild(card);
  });
}

// ---------- ОБРАНЕ ----------

function loadFavorites() {
  try {
    const saved = localStorage.getItem(FAVORITES_KEY);
    favorites = saved ? JSON.parse(saved) : [];

    if (!Array.isArray(favorites)) {
      favorites = [];
    }
  } catch (error) {
    console.error("Помилка завантаження обраного:", error);
    favorites = [];
  }

  renderFavorites();
}

function saveFavorites() {
  localStorage.setItem(
    FAVORITES_KEY,
    JSON.stringify(favorites)
  );
}

function isFavorite(place) {
  return favorites.some(item =>
    item.latitude === place.latitude &&
    item.longitude === place.longitude
  );
}

function updateFavoriteButton() {
  if (!selectedPlace) return;

  const saved = isFavorite(selectedPlace);

  favoriteButton.textContent = saved
    ? "★ У обраному"
    : "☆ Додати в обране";
}

function toggleFavorite() {
  if (!selectedPlace) return;

  if (isFavorite(selectedPlace)) {
    favorites = favorites.filter(item =>
      !(
        item.latitude === selectedPlace.latitude &&
        item.longitude === selectedPlace.longitude
      )
    );
  } else {
    favorites.push({
      name: selectedPlace.name,
      admin1: selectedPlace.admin1 || "",
      latitude: selectedPlace.latitude,
      longitude: selectedPlace.longitude
    });
  }

  saveFavorites();
  renderFavorites();
  updateFavoriteButton();
}

function renderFavorites() {
  favoritesList.innerHTML = "";

  if (favorites.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Тут поки немає збережених міст.";
    favoritesList.appendChild(empty);
    return;
  }

  favorites.forEach(place => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "favorite-item";
    button.textContent = `★ ${getPlaceDescription(place)}`;

    button.addEventListener("click", () => {
      loadWeather(place);
    });

    favoritesList.appendChild(button);
  });
}

// ---------- КАРТА MAPLIBRE ----------

function initializeMap() {
  if (map || mapInitialized) return;

  if (typeof maplibregl === "undefined") {
    showStatus(
      mapStatus,
      "Не вдалося завантажити MapLibre. Перевір підключення бібліотеки."
    );
    return;
  }

  try {
    map = new maplibregl.Map({
      container: "ukraineMap",
      style: "https://tiles.openfreemap.org/styles/dark",
      center: [31.2, 48.7],
      zoom: 5.5,
      minZoom: 5,
      maxZoom: 18
    });

    mapInitialized = true;

    map.addControl(
      new maplibregl.NavigationControl(),
      "top-right"
    );

    showStatus(mapStatus, "Завантажуємо карту України...");

    map.on("load", () => {
      showStatus(
        mapStatus,
        "Карта України завантажена! Натисни на населений пункт."
      );
      map.resize();
    });

    map.on("click", async event => {
      await findPlaceOnMap(
        event.lngLat.lat,
        event.lngLat.lng
      );
    });

    map.on("error", event => {
      console.error("MapLibre error:", event.error);
      showStatus(
        mapStatus,
        "Виникла помилка карти. Перевір інтернет-з'єднання."
      );
    });

  } catch (error) {
    console.error(error);
    map = null;
    mapInitialized = false;

    showStatus(
      mapStatus,
      "Помилка запуску карти. Перевір консоль браузера."
    );
  }
}

// ---------- ВИЗНАЧЕННЯ МІСЦЯ НА КАРТІ ----------

async function findPlaceOnMap(latitude, longitude) {
  showStatus(mapStatus, "Визначаємо населений пункт...");

  try {
    const url =
      "https://api.bigdatacloud.net/data/reverse-geocode-client?" +
      new URLSearchParams({
        latitude: latitude,
        longitude: longitude,
        localityLanguage: "uk"
      });

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Помилка визначення місця.");
    }

    const data = await response.json();

    if (data.countryCode !== "UA") {
      showStatus(
        mapStatus,
        "Будь ласка, вибери точку на території України."
      );
      return;
    }

    const name =
      data.locality ||
      data.city ||
      data.principalSubdivision ||
      "Населений пункт";

    const place = {
      name: name,
      admin1: data.principalSubdivision || "",
      latitude: latitude,
      longitude: longitude
    };

    if (mapMarker) {
      mapMarker.remove();
    }

    mapMarker = new maplibregl.Marker({
      color: "#00e89a"
    })
      .setLngLat([longitude, latitude])
      .setPopup(
        new maplibregl.Popup({ offset: 25 })
          .setText(`📍 ${getPlaceDescription(place)}`)
      )
      .addTo(map);

    mapMarker.togglePopup();

    await loadWeather(place);

  } catch (error) {
    console.error(error);

    showStatus(
      mapStatus,
      "Не вдалося визначити населений пункт. Спробуй іншу точку."
    );
  }
}

// ---------- ПЕРЕМИКАННЯ ВКЛАДОК ----------

function switchTab(tab) {
  if (tab === "map") {
    searchPanel.classList.add("hidden");
    mapPanel.classList.remove("hidden");

    mapTabButton.classList.add("active");
    searchTabButton.classList.remove("active");

    // Переносимо блок погоди під карту
    mapPanel.appendChild(weatherSection);

    initializeMap();

    setTimeout(() => {
      if (map) {
        map.resize();
      }
    }, 200);

  } else {
    mapPanel.classList.add("hidden");
    searchPanel.classList.remove("hidden");

    searchTabButton.classList.add("active");
    mapTabButton.classList.remove("active");

    // Повертаємо блок погоди до пошуку
    searchPanel.appendChild(weatherSection);
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

// ---------- ПОДІЇ ----------

searchButton.addEventListener("click", searchCities);

citySearch.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    searchCities();
  }
});

favoriteButton.addEventListener("click", toggleFavorite);

searchTabButton.addEventListener("click", () => {
  switchTab("search");
});

mapTabButton.addEventListener("click", () => {
  switchTab("map");
});

// ---------- ЗАПУСК ----------

loadFavorites();
