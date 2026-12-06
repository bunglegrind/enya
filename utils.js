/*jslint browser, unordered*/

function popup(dom, prompt, inner, buttons = 2) {
    if (!inner) {
        inner = Object.create(null);
        inner.element = dom.div({});
        inner.validate = () => true;
        inner.value = () => true;
    }
    function disable(element) {
        function disable_handler(event) {
            const container = document.body.querySelector("#popup");
            if (container) {
                event.stopImmediatePropagation();
                document.querySelector("#app").classList.remove("shadow");
                document.body.querySelector("#popup").remove();
                document.querySelector("#app").removeEventListener(
                    "click",
                    disable,
                    true
                );
            }
        }
        element.classList.add("shadow");
        element.addEventListener("click", disable_handler, true);

        return function enable() {
            document.querySelector("#app").classList.remove(
                "shadow"
            );
            document.querySelector("#app").removeEventListener(
                "click",
                disable_handler,
                true
            );
        };
    }

    const enable = disable(document.querySelector("#app"));
    const cancel_label = (
        buttons === 2
        ? "Cancel"
        : "OK"
    );

    return new Promise(function (resolve) {
        document.body.append(dom.div("popup")(
            dom.p("prompt")(prompt),
            inner.element,
            dom.div({})(
                (
                    buttons === 2
                    ? dom.button({
                        id: "Confirm",
                        click: function () {
                            if (inner.validate()) {
                                const container = (
                                    document.body.querySelector(
                                        "#popup"
                                    )
                                );
                                enable();
                                container.remove();
                                resolve(inner.value());
                            }
                        }
                    })("Confirm")
                    : ""
                ),
                dom.button({
                    click: function () {
                        const container = document.body.querySelector("#popup");
                        enable();
                        container.remove();
                        resolve(false);
                    },
                    id: cancel_label.toLowerCase()
                })(cancel_label)
            )
        ));
    });
}

function extract(keys, obj) {
    const toR = Object.create(null);
    keys.forEach(function (key) {
        toR[key] = obj[key];
    });

    return Object.freeze(toR);
}

function enforce_min_max(min, max) {
    return function ({target}) {
        if (Number(target.value) > max) {
            target.value = target.value.slice(0, target.value.length - 1);
        }
        if (Number(target.value) < min) {
            target.value = min;
        }
    };
}

function draw_range(
    {dom, type, value, range, labels, callback, label, wrapper, offset, scale}
) {
    offset = offset ?? 0;
    scale = scale ?? 1;
    let min;
    let max;
    if (scale > 0) {
        min = scale * (range.min - offset);
        max = scale * (range.max - offset);
    } else {
        max = scale * (range.min - offset);
        min = scale * (range.max - offset);
    }

    value = scale * (value - offset);
    let input_number;
    const input_range = dom.input({
        type: "range",
        min,
        max,
        value,
        id: `${type}-range`,
        name: type,
        change: function ({target}) {
            input_number.value = Number(target.value);
            return callback(type, scale * Number(target.value) + offset);
        },
        input: function ({target}) {
            input_number.value = scale * Number(target.value);
        }

    });
    input_number = dom.input({
        type: "number",
        value,
        min,
        max,
        id: `${type}-value`,
        keyup: enforce_min_max(min, max),
        change: function ({target}) {
            input_range.value = scale * Number(target.value);
            return callback(type, scale * Number(target.value) + offset);
        }
    });
    return dom[wrapper]({class: "range"})(
        dom.h2()(labels[type]),
        dom.label({for: `${type}-range`})(label),
        input_range,
        dom.label({for: `${type}-value`})("Value"),
        input_number
    );
}

function on_off_switch({dom, type, value, labels, callback, label}) {
    return dom.section({class: "switch"})(
        dom.h2()(labels[type]),
        dom.label({for: type})(label),
        dom.input({
            type: "checkbox",
            name: type,
            value,
            id: type,
            change: function ({target}) {
                return callback(target.name, Number(target.value));
            }
        })
    );
}

function draw_component({
    dom,
    name,
    enabled,
    edit_callback,
    enable_callback,
    label
}) {
    function add_check(attrs) {
        if (enabled) {
            attrs.checked = true;
        }
        return attrs;
    }

    function add_disabled(attrs) {
        if (!enabled) {
            attrs.disabled = true;
        }

        return attrs;
    }
    return dom.div({class: ["effect", name]})(
        dom.button(add_disabled({
            click: function () {
                return edit_callback();
            },
            type: "button"
        }))(
            label
        ),
        dom.label()(
            dom.input(add_check({
                type: "checkbox",
                change: function ({target}) {
                    return enable_callback(target.checked);
                }
            })),
            "Enabled"
        )
    );
}

function draw_select({selected, dom, type, options, callback, label}) {

    function add_selected(attrs) {
        if (attrs.value === selected) {
            attrs.selected = "selected";
        }

        return attrs;
    }

    return dom.div(type)(
        dom.label({for: `${type}-select`})(
            label
        ),
        dom.select({
            id: `${type}-select`,
            name: type,
            change: function ({target}) {
                return callback(type, Number(target.value));
            }
        })(
            ...options.map(function (label, i) {
                return dom.option(add_selected({value: i}))(label);
            })
        )
    );
}

function deep_equal(a, b) {
    if (a === b) {
        return true;
    }
    if (
        typeof a !== "object"
        || typeof b !== "object"
        || a === null
        || b === null
    ) {
        return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) {
        return false;
    }
    const keysA = Object.keys(a);
    if (keysA.length !== Object.keys(b).length) {
        return false;
    }
    return keysA.every(
        (key) => Object.hasOwn(b, key) && deep_equal(a[key], b[key])
    );
}

function extract_keys(keys) {
    return function (values) {
        return keys.reduce(
            function (acc, key) {
                const tor = {...acc};
                tor[key] = values[key];
                return tor;
            },
            {}
        );
    };
}

function verify_loaded_preset(expected, actual) {
    const expected_pars = Object.entries(expected[1]);
    const actual_pars = Object.entries(actual[1]);

    return (
        expected[0] === actual[0]
        && expected_pars.every(function ([k, v], i) {
            return (
                k === actual_pars[i][0]
                && v === actual_pars[i][1]
            );
        })
    );
}

export default Object.freeze({
    save: function (data, name) {
        const link = document.createElement("a");
        const file = new Blob(
            [JSON.stringify(data)],
            {type: "application/json"}
        );
        link.href = URL.createObjectURL(file);
        link.download = name;
        link.click();
        URL.revokeObjectURL(link.href);
    },
    load: async function (target) {
        const [file] = target.files;

        if (file) {
            return JSON.parse(await file.text());
        }
    },
    enter_name_popup: function enter_name_popup(dom, prompt) {
        const input = Object.create(null);
        input.element = dom.input({type: "text"});
        input.validate = function () {
            return input.element.value.length > 0;
        };
        input.value = function () {
            return input.element.value;
        };

        return popup(dom, prompt, input);
    },
    proceed_popup: function (dom, prompt) {
        return popup(dom, prompt);
    },
    confirm_popup: function (dom, prompt) {
        return popup(dom, prompt, undefined, 1);
    },
    extract,
    draw_range,
    on_off_switch,
    draw_component,
    draw_select,
    deep_equal,
    extract_keys,
    verify_loaded_preset
});
