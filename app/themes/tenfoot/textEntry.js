const textFields = 'input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="password"], [type="tel"], [type="url"]), textarea'

export function isManagedTextField(element) {
  return element instanceof HTMLElement && element.matches(textFields) && !element.disabled &&
    !element.closest('.tf-osk, .tf-tp, [data-tenfoot-native-text]') && !element.matches('.tf-tp-box, .tf-alarm-editor .dk-timefield-part')
}
