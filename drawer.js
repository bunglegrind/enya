/*jslint browser, unordered, for*/
import dom_builder from "./lib/dom.js";
import connect from "./templates/connect.js";
import main from "./templates/main.js";
import mixer from "./templates/mixer.js";
import effects from "./templates/effects.js";
import effect_template from "./templates/effect.js";
import utils from "./utils.js";
import ui from "./sonic-ui.js";

const {screens, labels} = ui;

const views = {connect, main, mixer, effects, effect: effect_template};

function factory(root, doc, guitar) {
    const dom = dom_builder(doc);

    function init() {
        draw("connect");
    }

    let pubsub;

    let stored_effects;

    function build_view_state(actual, effect) {
        if (!stored_effects) {
            return Object.create(null);
        }

        const extract_effects = utils.extract_keys(
            effect
            ? [effect]
            : guitar.metadata().effects
        );

        return {
            restore_disabled: utils.deep_equal(
                extract_effects(actual),
                extract_effects(stored_effects)
            )
        };
    }

    function load(assessing, data, callback) {
        return async function (state) {
            if (!utils.verify_loaded_preset(
                assessing,
                Object.entries(state)[0]
            )) {
                throw new Error("Error. Aborting");
            }
            if (data.length > 0) {
                pubsub.set(load(data[0], data.slice(1), callback));
                return await guitar.write(data[0][0], data[0][1]);
            }

            await callback("Preset imported correctly");
            return await draw("effects");
        };
    }

    const handles = Object.freeze({
        edit_effect: function (name) {
            return async function () {
                await draw("effect", name);
            };
        },
        update_effect: function (effect, values) {
            return async function (name, value) {
                const v = {...values};
                v[name] = value;
                await guitar.update(effect, v);
                await draw("effect", effect);
            };
        },
        toggle_effect: function (component) {
            return async function (enabled) {
                if (enabled) {
                    await guitar.enable(component);
                } else {
                    await guitar.disable(component);
                }
                return await draw("effects");
            };
        },
        connect: async function () {
            pubsub = await guitar.connect(init);
            return await draw("main");
        },
        disconnect: async function () {

// cleanup performed by the cleanup handle

            await guitar.disconnect();
            return draw("connect");
        },
        edit_preset: async function () {
            stored_effects = await guitar.get(guitar.metadata().effects);
            return await draw("effects");
        },
        mixer: async function () {
            return await draw("mixer");
        },
        set_preset: async function ({currentTarget}) {

            await guitar.switch_preset(
                Number(currentTarget.getAttribute("data-row")),
                Number(currentTarget.getAttribute("data-element"))
            );
            draw("main");
        },
        set_shutdown: async function ({currentTarget}) {
            await guitar.update(
                "autoshutdown",
                {value: Number(currentTarget.getAttribute("data-value"))}
            );

            draw("main");
        },
        back: async function () {
            stored_effects = undefined;
            return await draw("main");
        },
        back_edit: async function () {
            return await draw("effects");
        },
        load_preset: async function (data, callback) {
            data = Object.entries(data);
            if (
                data.some((d) => !guitar.metadata().effects.includes(d[0]))
                || guitar.metadata().effects.some(
                    (f) => !data.map((d) => d[0]).includes(f)
                )
            ) {
                throw new Error("Invalid uploaded preset");
            }

            await Promise.all(
                data.map(function ([component, parameters]) {
                    if (!parameters.status) {
                        return guitar.disable(component);
                    }
                    return guitar.enable(component).then(
                        function () {
                            return guitar.update(component, parameters);
                        }
                    );
                })
            );

            return await callback("Preset successfully loaded");
        },
        refresh: () => draw("effects"),
        save_preset_fields: () => guitar.metadata().effects,
        mixer_fields: () => guitar.metadata().mixer,
        update_volume: async function (name, value) {
            await guitar.update(name, {value});
            return await draw("mixer");
        },
        restore: async function (effect) {
            if (effect) {
                if (stored_effects[effect].status) {
                    await guitar.enable(effect);
                } else {
                    await guitar.disable(effect);
                }
                await guitar.update(effect, stored_effects[effect]);
                return await draw("effect", effect);
            }

            for (let eff of Object.keys(stored_effects)) {
                if (stored_effects[eff].status) {
                    await guitar.enable(eff);
                } else {
                    await guitar.disable(eff);
                }
                await guitar.update(eff, stored_effects[eff]);
            }

            return await draw("effects");
        }
    });

    async function draw(screen, effect) {
        if (!screen) {
            throw new Error("Invalid screen");
        }

        const components = [...screens[screen]];

// insert actual effect

        if (screen === "effect") {
            if (!effect) {
                throw new Error("Bad effect name");
            }
            components.push(effect);
        }

        let parameters = {
            ...await guitar.get(components)
        };
        parameters = {
            ...parameters,
            ...build_view_state(parameters, effect)
        };
        parameters.metadata = guitar.metadata(components);

        return root.replaceChildren(
            ...views[screen](parameters, dom, handles, labels, effect)
        );
    }


    return Object.freeze({init});
}

export default Object.freeze(factory);
