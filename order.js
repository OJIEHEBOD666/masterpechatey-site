"use strict";

const byId = (id) => document.getElementById(id);
const form = byId("order-form");
const sections = [...form.querySelectorAll(".form-step")];
const tabs = [...document.querySelectorAll("[data-service]")];
const files = [];
const pointAddresses = {ozon: "", cdek: ""};
const services = {
  restore: {title: "Восстановление по оттиску", step: "Оттиск", description: "Пришлите чёткое фото или скан. Мастер оценит сложность и назовёт точную цену."},
  ip: {title: "Новая печать для ИП", step: "Макет", description: "Подберите макет. Реквизиты, оснастку и цвет можно указать на следующем шаге.", business: true},
  ooo: {title: "Новая печать для ООО", step: "Макет", description: "Подберите макет. Для варианта с логотипом приложите изображение на следующем шаге.", business: true},
  stamp: {title: "Штамп на заказ", step: "Макет или текст", description: "Приложите макет, если он готов. Текст, назначение и пожелания укажите на следующем шаге."},
  facsimile: {title: "Факсимиле", step: "Образец", description: "Приложите чёткое фото подписи с линейкой рядом или скан листа А4. Снимайте прямо сверху."},
  doctor: {title: "Печать для врача", step: "Образец", description: "Прикрепите готовый образец, если он есть. ФИО, специальность и пожелания можно указать на следующем шаге."},
};
const pageSize = 12;
const bodyNames = {manual: "Ручная", auto: "Автоматическая", pocket: "Карманная"};
const roundModelNames = {auto: "Trodat 4642", pocket: "Trodat 9342 Mouse"};
const deliveryNames = {pickup: "Самовывоз", courier: "Курьер", ozon: "Ozon", cdek: "СДЭК"};
let serviceKey = "restore";
let deliveryKey = "pickup";
let selectedTemplate = null;
let templateGroup = "basic";
let galleryLimit = pageSize;
let viewedTemplate = null;
let step = 1;
let productGroup = "";
let selectedProduct = null;

const selectedRadio = (name) => form.elements[name].value;
const rubles = (value) => new Intl.NumberFormat("ru-RU").format(value) + " ₽";
const fieldValue = (id) => byId(id).value.trim();
const show = (id, visible) => { byId(id).hidden = !visible; };

function renderTemplates() {
  const catalog = artworkCatalog[serviceKey];
  if (!catalog) return;
  const templates = templateGroup === "logo" ? catalog.logo : catalog.standard;
  const visible = templates.slice(0, templateGroup === "basic" ? 5 : galleryLimit);
  for (const button of byId("template-controls").querySelectorAll("[data-layout-group]")) {
    button.setAttribute("aria-pressed", String(button.dataset.layoutGroup === templateGroup));
  }
  const templateCards = visible.map((template) => {
    const option = document.createElement("div");
    option.className = "template-card";
    const label = document.createElement("label");
    label.className = "template-option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "template";
    input.value = template.id;
    input.checked = template.id === selectedTemplate?.id;
    const tile = document.createElement("span");
    const image = document.createElement("img");
    image.src = assetUrl(template.path);
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    const title = document.createElement("strong");
    title.textContent = template.title;
    const fee = document.createElement("small");
    fee.textContent = template.extra === null ? "По оценке" : template.extra ? "+" + rubles(template.extra) : "В базовой цене";
    const enlarge = document.createElement("button");
    enlarge.type = "button";
    enlarge.className = "template-enlarge";
    enlarge.textContent = "Увеличить";
    enlarge.setAttribute("aria-label", "Увеличить: " + template.title);
    enlarge.addEventListener("click", () => {
      viewedTemplate = template;
      byId("template-dialog-title").textContent = template.title;
      byId("template-dialog-image").alt = template.title;
      byId("template-dialog-image").src = assetUrl(template.path);
      byId("template-dialog").showModal();
    });
    tile.append(image, title, fee);
    label.append(input, tile);
    option.append(label, enlarge);
    return option;
  });
  byId("template-list").replaceChildren(...templateCards);
  show("template-more", templateGroup === "all" && visible.length < templates.length);
  byId("template-more").textContent = "Показать ещё · " + visible.length + " из " + templates.length;
}

function renderProduct() {
  const body = selectedRadio("body");
  const round = Boolean(services[serviceKey].business);
  const rectangle = serviceKey === "stamp" ? fieldValue("stamp-model") : "";
  const group = round ? body : rectangle;
  show("product-picker", Boolean(group));
  show("pad-choice", body === "manual");
  if (!group) {
    productGroup = "";
    selectedProduct = null;
    return;
  }

  const photos = round ? roundPhotos[body] : rectangularPhotos[rectangle];
  if (group !== productGroup) selectedProduct = photos?.[0] || null;
  productGroup = group;
  if (body === "manual" && round) selectedProduct = manualPhotos[byId("add-pad").checked ? "withPad" : "plain"];
  const model = round ? roundModelNames[body] : "Colop " + rectangle;
  const caption = model ? model + " · " + selectedProduct.name.toLowerCase() : selectedProduct.name;
  byId("product-photo").src = assetUrl(selectedProduct.path);
  byId("product-photo").alt = caption;
  byId("product-name").textContent = caption;
  show("product-options", Boolean(photos));
  byId("product-options").replaceChildren(...(photos || []).map((photo) => {
    const option = document.createElement("button");
    option.type = "button";
    option.title = photo.name;
    option.setAttribute("aria-pressed", String(photo === selectedProduct));
    const image = document.createElement("img");
    image.src = assetUrl(photo.path);
    image.alt = "";
    image.loading = "lazy";
    const label = document.createElement("span");
    label.textContent = photo.name;
    option.append(image, label);
    option.addEventListener("click", () => {
      selectedProduct = photo;
      renderProduct();
      [...byId("product-options").children].find((item) => item.title === photo.name)?.focus();
      updateSummary();
    });
    return option;
  }));
}

function chooseService(key) {
  if (key !== serviceKey) {
    byId("company-name").value = "";
    byId("registration").value = "";
    selectedTemplate = artworkCatalog[key]?.standard[0] || null;
    templateGroup = "basic";
    galleryLimit = pageSize;
  }
  serviceKey = key;
  const service = services[key];
  tabs.forEach((tab) => {
    const selected = tab.dataset.service === key;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  byId("order-panel").setAttribute("aria-labelledby", "service-" + key);
  byId("service-title").textContent = service.title;
  byId("service-description").textContent = service.description;
  byId("step-one-name").textContent = service.step;
  show("template-block", Boolean(service.business));
  show("company-fields", Boolean(service.business));
  show("restore-options", key === "restore");
  show("stamp-fields", key === "stamp");
  byId("company-label").firstElementChild.textContent = key === "ip" ? "ФИО предпринимателя" : "Название организации";
  byId("registration-label").textContent = key === "ip" ? "ОГРНИП" : "ОГРН";
  byId(service.business ? "upload-step-two" : "upload-step-one").append(byId("upload-box"));
  if (service.business) renderTemplates();
  renderProduct();
  showStep(1, false);
}

function showStep(value, focus = true) {
  step = value;
  clearError();
  sections.forEach((section) => { section.hidden = Number(section.dataset.step) !== step; });
  [...form.querySelectorAll(".steps li")].forEach((item, index) => {
    if (index + 1 === step) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  show("back", step > 1);
  show("next", step < 3);
  show("submit-order", step === 3);
  if (focus) sections[step - 1].querySelector("h3").focus();
  updateSummary();
}

function renderFiles() {
  const items = files.map((file, index) => {
    const item = document.createElement("li");
    const filename = document.createElement("span");
    filename.textContent = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Убрать";
    remove.setAttribute("aria-label", "Убрать файл " + file.name);
    remove.addEventListener("click", () => {
      files.splice(index, 1);
      renderFiles();
      const nearest = byId("file-list").querySelectorAll("button");
      (nearest[index] || nearest[index - 1] || byId("order-files")).focus();
      updateSummary();
    });
    item.append(filename, remove);
    return item;
  });
  byId("file-list").replaceChildren(...items);
}

function syncDelivery() {
  const nextDelivery = selectedRadio("delivery");
  if (deliveryKey in pointAddresses) pointAddresses[deliveryKey] = fieldValue("point-address");
  deliveryKey = nextDelivery;
  show("delivery-pickup", nextDelivery === "pickup");
  show("delivery-courier", nextDelivery === "courier");
  show("delivery-point", nextDelivery === "ozon" || nextDelivery === "cdek");
  show("recipient-field", nextDelivery === "cdek");
  if (!(nextDelivery in pointAddresses)) return;
  const isOzon = nextDelivery === "ozon";
  byId("point-address").value = pointAddresses[nextDelivery];
  byId("point-label").textContent = "Адрес пункта выдачи " + deliveryNames[nextDelivery];
  byId("point-map").href = "https://yandex.ru/maps/?text=" + encodeURIComponent(deliveryNames[nextDelivery] + " пункт выдачи Москва");
  byId("point-tip").textContent = isOzon ? "Москва и область: 150 ₽, предоплата, ориентир 2–3 дня." : "Москва: 350 ₽, ориентир 1–2 дня. Стоимость по области уточнит мастер.";
}

function updateSummary() {
  const service = services[serviceKey];
  const body = selectedRadio("body");
  const urgency = fieldValue("urgency");
  const rows = [];
  let price = "По запросу";
  let note = "Мастер подтвердит цену после проверки задания.";
  if (serviceKey === "restore" && fieldValue("restore-type") === "round") {
    price = "от 900 ₽";
    note = "Ориентир для круглой печати ООО 39 мм на ручной оснастке. Итог зависит от оттиска.";
  }
  if (service.business) {
    const protection = byId("add-protection").checked;
    rows.push(["Макет", selectedTemplate.title], ["Оснастка", bodyNames[body] + (body === "manual" ? "" : ", " + selectedProduct.name.toLowerCase())]);
    if (protection) rows.push(["Элементы защиты", "+400 ₽ · пример"]);
    if (selectedTemplate.extra !== null) {
      const base = 600 + selectedTemplate.extra + (protection ? 400 : 0);
      price = (body === "manual" && urgency === "normal" && !byId("add-pad").checked ? "" : "от ") + rubles(base);
    }
    note = selectedTemplate.extra === null
      ? "Мастер оценит логотип, оснастку и срок. Базовые 600 ₽ в этом макете — демонстрационный ориентир."
      : "Базовая цена и доплата за защиту показаны для примера. Стоимость оснастки, подушки и срочности мастер уточнит.";
  }
  if (serviceKey === "stamp" && selectedProduct) {
    rows.push(["Оснастка", "Colop " + fieldValue("stamp-model") + ", " + selectedProduct.name.toLowerCase()]);
  }
  if (files.length) rows.push(["Файлы", String(files.length)]);
  if (urgency !== "normal") rows.push(["Изготовление", urgency === "today" ? "К вечеру сегодня" : "За час"]);
  if (step === 3) {
    const deliveryDetail = {pickup: "Марксистская, 20с8", courier: "По тарифу", ozon: "150 ₽", cdek: "350 ₽ по Москве"};
    rows.push([deliveryNames[deliveryKey], deliveryDetail[deliveryKey]]);
  }
  byId("summary-service").textContent = service.title;
  byId("summary-price").textContent = price;
  byId("summary-note").textContent = note;
  byId("summary-lines").replaceChildren(...rows.map(([name, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = name;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  }));
}

function phoneParts(value) {
  const digits = value.replace(/\D/g, "");
  const plus = value.trim().startsWith("+");
  if (plus && !digits.startsWith("7")) return null;
  if (plus || (digits.length >= 11 && /^[78]/.test(digits)) || /^[78]$/.test(digits)) return digits.slice(1);
  return digits;
}

function formatPhone(value) {
  const number = phoneParts(value);
  if (number === null || (!number && !value.replace(/\D/g, ""))) return value;
  if (!number) return "+7 ";
  let result = "+7 (" + number.slice(0, 3);
  if (number.length >= 3) result += ") ";
  if (number.length > 3) result += number.slice(3, 6);
  if (number.length > 6) result += "-" + number.slice(6, 8);
  if (number.length > 8) result += "-" + number.slice(8);
  return result;
}

function validPhone(value) {
  const allowed = /^(?:\+7|[78])?[\d\s()-]+$/;
  return allowed.test(value) && /^[3489]\d{9}$/.test(phoneParts(value) || "");
}

function validEmail(value) {
  const localAndDomain = /^[a-z\d_+%-]+(?:\.[a-z\d_+%-]+)*@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/i;
  return value.length <= 254 && localAndDomain.test(value);
}

function clearError() {
  byId("form-error").textContent = "";
  byId("phone-error").textContent = "";
  form.querySelectorAll('[aria-invalid="true"]').forEach((field) => field.removeAttribute("aria-invalid"));
}

function fail(message, target) {
  if (target === "phone") byId("phone-error").textContent = message;
  else byId("form-error").textContent = message;
  if (target) {
    byId(target).setAttribute("aria-invalid", "true");
    byId(target).focus();
  }
  return false;
}

function validate() {
  clearError();
  if (step === 1 && ["restore", "facsimile"].includes(serviceKey) && !files.length) {
    return fail("Добавьте фото или скан.", "order-files");
  }
  if (step === 2 && services[serviceKey].business) {
    if (!fieldValue("company-name")) return fail("Укажите ФИО или название для макета.", "company-name");
    const digits = serviceKey === "ip" ? 15 : 13;
    if (!new RegExp("^\\d{" + digits + "}$").test(fieldValue("registration"))) {
      return fail("Введите " + digits + " цифр в поле «" + byId("registration-label").textContent + "».", "registration");
    }
    if (!fieldValue("company-city")) return fail("Укажите город для макета.", "company-city");
    if (selectedTemplate.extra === null && !files.length && !fieldValue("notes")) {
      return fail("Приложите логотип или напишите, какое изображение нужно.", "order-files");
    }
  }
  if (step !== 3) return true;
  if (!validPhone(fieldValue("phone"))) return fail("Введите российский номер в формате +7 (999) 123-45-67.", "phone");
  if (fieldValue("email") && !validEmail(fieldValue("email"))) return fail("Проверьте email. Например, name@example.ru.", "email");
  if (fieldValue("channel") === "telegram" && !/^@?[a-z][a-z\d_]{4,31}$/i.test(fieldValue("telegram-name"))) {
    return fail("Укажите имя пользователя Telegram, например @username.", "telegram-name");
  }
  if (deliveryKey === "courier" && !fieldValue("courier-address")) return fail("Укажите адрес доставки.", "courier-address");
  if (deliveryKey === "cdek" && fieldValue("recipient").split(/\s+/).length < 3) return fail("Укажите фамилию, имя и отчество получателя.", "recipient");
  if (deliveryKey in pointAddresses && !fieldValue("point-address")) return fail("Укажите адрес выбранного пункта выдачи.", "point-address");
  return true;
}

tabs.forEach((tab) => tab.addEventListener("click", () => chooseService(tab.dataset.service)));
document.querySelector(".service-tabs").addEventListener("keydown", (event) => {
  const directions = {ArrowLeft: -1, ArrowRight: 1};
  if (!(event.key in directions) && event.key !== "Home" && event.key !== "End") return;
  event.preventDefault();
  let index = tabs.findIndex((tab) => tab.dataset.service === serviceKey);
  if (event.key === "Home") index = 0;
  else if (event.key === "End") index = tabs.length - 1;
  else index = (index + directions[event.key] + tabs.length) % tabs.length;
  tabs[index].focus();
  chooseService(tabs[index].dataset.service);
});
document.querySelectorAll("[data-order]").forEach((link) => link.addEventListener("click", () => chooseService(link.dataset.order)));
document.querySelectorAll("[data-hero-photo]").forEach((image) => {
  image.src = assetUrl(heroPhotos[image.dataset.heroPhoto]);
});
byId("template-controls").addEventListener("click", (event) => {
  const groupButton = event.target.closest("[data-layout-group]");
  if (!groupButton) return;
  templateGroup = groupButton.dataset.layoutGroup;
  galleryLimit = pageSize;
  renderTemplates();
});
byId("template-more").addEventListener("click", () => {
  const firstNew = galleryLimit;
  galleryLimit += pageSize;
  renderTemplates();
  byId("template-list").children[firstNew]?.querySelector("input").focus();
});
byId("confirm-template").addEventListener("click", () => {
  selectedTemplate = viewedTemplate;
  byId("template-dialog").close();
  const selected = form.querySelector('input[name="template"]:checked');
  if (selected) selected.checked = false;
  const next = form.querySelector('input[name="template"][value="' + selectedTemplate.id + '"]');
  if (next) {
    next.checked = true;
    next.focus();
  }
  updateSummary();
});
byId("order-files").addEventListener("change", (event) => {
  let skipped = false;
  for (const file of event.target.files) {
    if (!/\.(jpe?g|png|pdf|heic|heif|tiff?|webp|bmp|gif|svg|eps|ai|cdr)$/i.test(file.name)) {
      skipped = true;
      continue;
    }
    if (!files.some((other) => other.name === file.name && other.size === file.size && other.lastModified === file.lastModified)) files.push(file);
  }
  event.target.value = "";
  byId("upload-feedback").textContent = skipped ? "Один или несколько файлов пропущены: выберите изображение, PDF или файл макета." : "";
  clearError();
  renderFiles();
  updateSummary();
});
form.addEventListener("change", (event) => {
  const field = event.target;
  if (field.name === "template") {
    const catalog = artworkCatalog[serviceKey];
    selectedTemplate = [...catalog.standard, ...catalog.logo].find((template) => template.id === field.value);
  }
  if (field.name === "body" || ["add-pad", "stamp-model"].includes(field.id)) renderProduct();
  if (field.name === "delivery") syncDelivery();
  if (field.id === "channel") show("telegram-field", fieldValue("channel") === "telegram");
  if (field.id === "restore-type") {
    byId("image-tip").textContent = field.value === "round"
      ? "Для обычной круглой печати размеры можно не указывать. Подойдёт фотография прямо сверху или скан листа А4."
      : "Положите рядом линейку и сделайте фото прямо сверху. Вместо фото можно прислать скан листа А4.";
  }
  clearError();
  updateSummary();
});
byId("phone").addEventListener("input", (event) => {
  const field = event.target;
  if (/^\+?[\d\s()-]*$/.test(field.value) && event.inputType !== "deleteContentBackward") field.value = formatPhone(field.value);
  if (validPhone(field.value.trim())) clearError();
});
byId("phone").addEventListener("blur", (event) => {
  const field = event.target;
  if (validPhone(field.value.trim())) field.value = formatPhone(field.value.trim());
});
byId("next").addEventListener("click", () => { if (validate()) showStep(step + 1); });
byId("back").addEventListener("click", () => showStep(step - 1));
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!validate()) return;
  if (step < 3) {
    showStep(step + 1);
    return;
  }
  byId("confirmation-order").textContent = services[serviceKey].title + " · " + deliveryNames[deliveryKey] + ".";
  byId("confirmation").showModal();
});

chooseService("restore");
