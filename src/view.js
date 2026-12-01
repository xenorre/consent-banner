function element(tag, part, text) {
  const node = document.createElement(tag);
  if (part) node.className = "cb-" + part;
  if (text) node.textContent = text;
  return node;
}

function button(text, part, action) {
  const node = element("button", part, text);
  node.type = "button";
  node.dataset.cbAction = action;
  if (action === "settings") node.setAttribute("aria-haspopup", "dialog");
  return node;
}

export function renderBanner({ categories, copy, locale, policyUrl, theme, variant }) {
  const root = element("div", "root");
  root.dataset.consentBanner = "";
  root.dataset.theme = theme;
  root.dataset.variant = variant;
  root.lang = locale;

  const widget = element("div", "widget");
  const modal = variant === "modal";
  const banner = element(modal ? "dialog" : "section", "banner");
  const title = element("h2", "", copy.title);
  title.id = "consent-banner-title";
  banner.setAttribute("aria-labelledby", title.id);
  if (modal) {
    banner.setAttribute("closedby", "none");
    title.tabIndex = -1;
    title.setAttribute("autofocus", "");
    banner.setAttribute("aria-describedby", "consent-banner-summary consent-banner-purposes");
  }
  const purposeNames = new Intl.ListFormat(locale).format(categories.map(category => category.label));
  const purposes = element("p", "purposes");
  purposes.id = "consent-banner-purposes";
  purposes.append(element("strong", "", copy.purposes + ": "), purposeNames);

  function policyLink() {
    const link = element("a", "link", copy.policy);
    link.href = policyUrl;
    return link;
  }

  const firstActions = element("div", "actions");
  const reject = button(copy.reject, "choice", "reject");
  firstActions.append(reject, button(copy.accept, "choice", "accept"));
  const settings = button(copy.settings, modal ? "choice" : "link", "settings");
  if (modal) settings.classList.add("cb-customize");
  const bannerPolicy = policyLink();
  const bannerCopy = element("div", "copy");
  const summary = element("p", "", copy.summary);
  summary.id = "consent-banner-summary";
  const bannerControls = element("div", "controls");

  if (modal) {
    const bannerHeader = element("header", "modal-header");
    bannerHeader.append(title);
    firstActions.append(settings);
    bannerCopy.append(summary, purposes);
    bannerControls.append(firstActions, bannerPolicy);
    banner.append(bannerHeader, bannerCopy, bannerControls);
  } else {
    const secondary = element("div", "secondary");
    secondary.append(settings, bannerPolicy);
    bannerCopy.append(title, summary, purposes);
    bannerControls.append(firstActions, secondary);
    banner.append(bannerCopy, bannerControls);
  }

  const reopen = button(copy.reopen, "reopen", "settings");
  const status = element("p", "status");
  status.setAttribute("role", "status");

  const dialog = element("dialog", "dialog");
  const header = element("div", "dialog-header");
  const settingsTitle = element("h2", "", copy.settingsTitle);
  settingsTitle.id = "consent-banner-settings-title";
  settingsTitle.tabIndex = -1;
  settingsTitle.setAttribute("autofocus", "");
  const close = button("×", "close", "close");
  close.setAttribute("aria-label", copy.close);
  const intro = element("p", "", copy.settingsIntro);
  intro.id = "consent-banner-settings-intro";
  dialog.setAttribute("aria-labelledby", settingsTitle.id);
  dialog.setAttribute("aria-describedby", intro.id);
  header.append(settingsTitle, close);

  const list = element("div", "categories");
  const necessary = element("div", "category");
  const necessaryTitle = element("div", "category-label");
  necessaryTitle.append(element("h3", "", copy.necessary), element("span", "", copy.alwaysActive));
  necessary.append(necessaryTitle, element("p", "", copy.necessaryDescription));
  list.append(necessary);

  const inputs = new Map();
  for (const category of categories) {
    const row = element("div", "category");
    const description = element("p", "", category.description);
    const heading = element("h3");
    const label = element("label", "", category.label);
    const input = element("input");
    input.type = "checkbox";
    input.id = "consent-banner-purpose-" + category.id;
    description.id = input.id + "-description";
    input.setAttribute("aria-describedby", description.id);
    label.htmlFor = input.id;
    heading.append(label);
    row.append(heading, input, description);
    list.append(row);
    inputs.set(category.id, input);
  }

  const dialogActions = element("div", "actions");
  dialogActions.append(button(copy.reject, "choice", "reject"), button(copy.save, "choice", "save"));
  const dialogPolicy = policyLink();
  const dialogBody = element("div", "dialog-body");
  const dialogFooter = element("footer", "dialog-footer");
  dialogBody.append(intro, list);
  dialogFooter.append(dialogActions, dialogPolicy);
  dialog.append(header, dialogBody, dialogFooter);
  if (!modal) widget.append(banner);
  widget.append(reopen, status);
  root.append(widget);
  if (modal) root.append(banner);
  root.append(dialog);
  return { root, banner, bannerPolicy, reopen, settings, dialog, dialogPolicy, inputs, status };
}
