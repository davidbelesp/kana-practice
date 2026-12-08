
var handwriting = function (obj) {
    if (obj instanceof handwriting) return obj;
    if (!(this instanceof handwriting)) return new handwriting(obj);
    this._wrapped = obj;
};

handwriting.recognize = function (trace, options, callback, onError) {
    if (handwriting.Canvas && this instanceof handwriting.Canvas) {
        trace = this.trace;
        options = this.options;
        callback = this.callback;
    } else if (!options) options = {};
    var data = JSON.stringify({
        "options": "enable_pre_space",
        "requests": [{
            "writing_guide": {
                "writing_area_width": options.width || this.width || undefined,
                "writing_area_height": options.height || this.width || undefined
            },
            "ink": trace,
            "language": options.language || "zh_TW"
        }]
    });
    var xhr = new XMLHttpRequest();
    const reportError = (error) => {
        if (onError) onError(error);
        else console.error(error);
    };
    xhr.addEventListener("load", () => {
        if (xhr.status !== 200) {
            reportError(new Error("Handwriting recognition returned HTTP " + xhr.status));
            return;
        }
        let results;
        try {
            const response = JSON.parse(xhr.responseText);
            results = response[1]?.[0]?.[1];
            if (!Array.isArray(results)) throw new Error("Handwriting recognition returned no results");
        } catch (error) {
            reportError(error);
            return;
        }
        if (options.numOfWords) results = results.filter((result) => result.length === options.numOfWords);
        if (options.numOfReturn) results = results.slice(0, options.numOfReturn);
        callback(results, undefined);
    });
    xhr.addEventListener("error", () => reportError(new Error("Could not reach handwriting recognition")));
    xhr.addEventListener("timeout", () => reportError(new Error("Handwriting recognition timed out")));
    xhr.timeout = 12000;
    xhr.open("POST", "https://www.google.com.tw/inputtools/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8");
    xhr.setRequestHeader("content-type", "application/json");
    xhr.send(data);
};

export default handwriting;
