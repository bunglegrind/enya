/*jslint browser, unordered*/


export default Object.freeze(function (ignore, dom, handles) {
    return [dom.button({id: "connect", "click": handles.connect})("Connect")];

});
