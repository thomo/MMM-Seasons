/**
 * @jest-environment jsdom
 */

const fs = require("fs");
const path = require("path");

global.Module = { register: jest.fn() };
global.Log = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };

require("../MMM-Seasons.js");
const [moduleName, moduleDefinition] = global.Module.register.mock.calls[0];

// month is 1-based here, to read like a calendar date
const day = (month, date) => new Date(2026, month - 1, date, 12);

const createInstance = (config = {}) => {
	const instance = Object.assign({}, moduleDefinition);
	instance.name = moduleName;
	instance.file = (file) => `modules/MMM-Seasons/${file}`;
	instance.updateDom = jest.fn();
	instance.config = Object.assign({}, moduleDefinition.defaults, config);
	return instance;
};

describe("MMM-Seasons", () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	afterEach(() => {
		jest.restoreAllMocks();
		jest.useRealTimers();
	});

	test("registers under its name and loads its stylesheet", () => {
		expect(moduleName).toBe("MMM-Seasons");
		expect(createInstance().getStyles()).toEqual(["MMM-Seasons.css"]);
	});

	describe("getSeason", () => {
		test.each([
			[2, 28, "winter"], [3, 1, "spring"],
			[5, 31, "spring"], [6, 1, "summer"],
			[8, 31, "summer"], [9, 1, "fall"],
			[11, 30, "fall"], [12, 1, "winter"], [1, 1, "winter"],
		])("meteorological: %i-%i is %s", (month, date, season) => {
			expect(createInstance().getSeason(day(month, date))).toBe(season);
		});

		test.each([
			[1, 1, "winter"], [3, 19, "winter"], [3, 20, "spring"],
			[6, 20, "spring"], [6, 21, "summer"],
			[9, 21, "summer"], [9, 22, "fall"],
			[12, 20, "fall"], [12, 21, "winter"],
		])("astronomical: %i-%i is %s", (month, date, season) => {
			const instance = createInstance({ seasonMode: "astronomical" });
			expect(instance.getSeason(day(month, date))).toBe(season);
		});

		test.each([
			[1, "summer"], [4, "fall"], [7, "winter"], [10, "spring"],
		])("southern hemisphere: month %i is %s", (month, season) => {
			const instance = createInstance({ hemisphere: "south" });
			expect(instance.getSeason(day(month, 15))).toBe(season);
		});
	});

	describe("getOccasion", () => {
		test.each([
			[10, 23, null], [10, 24, "halloween"], [10, 31, "halloween"], [11, 1, null],
			[11, 30, null], [12, 1, "christmas"], [12, 26, "christmas"], [12, 27, null],
			[12, 30, null], [12, 31, "newYear"], [1, 1, "newYear"], [1, 2, null],
		])("%i-%i is %s", (month, date, occasion) => {
			expect(createInstance().getOccasion(day(month, date))).toBe(occasion);
		});

		test("the shortest active occasion wins", () => {
			const instance = createInstance({ occasions: { birthday: { from: "12-12", to: "12-12" } } });
			expect(instance.getOccasion(day(12, 12))).toBe("birthday");
			expect(instance.getOccasion(day(12, 13))).toBe("christmas");
		});

		test("disabled occasions and occasions without valid dates are ignored", () => {
			const instance = createInstance({ occasions: { halloween: false, broken: { from: "soon" } } });
			expect(instance.getOccasion(day(10, 31))).toBeNull();
		});
	});

	describe("getThemeName", () => {
		test("follows the calendar, occasions first", () => {
			const instance = createInstance();
			expect(instance.getThemeName(day(7, 1))).toBe("summer");
			expect(instance.getThemeName(day(10, 31))).toBe("halloween");
		});

		test.each(["fall", "halloween"])("can be forced to %s", (theme) => {
			expect(createInstance({ theme }).getThemeName(day(7, 1))).toBe(theme);
		});

		test("falls back to the calendar for an unknown theme", () => {
			expect(createInstance({ theme: "monsoon" }).getThemeName(day(7, 1))).toBe("summer");
		});
	});

	describe("getTheme", () => {
		beforeEach(() => {
			jest.useFakeTimers();
		});

		test("season overrides keep the other settings", () => {
			const instance = createInstance({ seasons: { fall: { size: 40 } } });
			const { settings } = instance.getTheme("fall");
			expect(settings.size).toBe(40);
			expect(settings.movement).toBe("windy");
		});

		test("christmas is mixed into the particles of the season", () => {
			jest.setSystemTime(day(12, 24));
			const { settings, items } = createInstance().getTheme("christmas");
			expect(items.filter((item) => item.image)).toHaveLength(3);
			expect(items.filter((item) => item.emoji).map((item) => item.emoji)).toEqual(["🎄", "🎁"]);
			expect(settings.particleCount).toBe(100);
		});

		test("other occasions replace the particles of the season", () => {
			jest.setSystemTime(day(12, 31));
			const { items } = createInstance().getTheme("newYear");
			expect(items.map((item) => item.emoji)).toEqual(["🎆", "🎇", "✨"]);
		});
	});

	describe("getItems", () => {
		test("entries override the theme settings", () => {
			const instance = createInstance();
			const items = instance.getItems(Object.assign({}, instance.baseTheme, {
				emojis: ["🌸", { emoji: "🐝", movement: "long around", size: 20, weight: 0.2 }],
			}));
			expect(items[0]).toMatchObject({ emoji: "🌸", movement: "downwards", size: 24, weight: 1 });
			expect(items[1]).toMatchObject({ emoji: "🐝", movement: "long-around", size: 20, weight: 0.2 });
		});

		test.each([
			["my-images/oak.png", "modules/MMM-Seasons/my-images/oak.png"],
			["/oak.png", "/oak.png"],
			["https://example.com/oak.png", "https://example.com/oak.png"],
		])("resolves image %s to %s", (image, expected) => {
			const instance = createInstance();
			const items = instance.getItems(Object.assign({}, instance.baseTheme, { images: [image] }));
			expect(items[0].image).toBe(expected);
		});

		test.each([
			["spring", 4], ["summer", 4], ["fall", 4], ["winter", 3],
		])("the sample images of %s exist", (season, imagesCount) => {
			const instance = createInstance({ seasons: { [season]: { imagesCount } } });
			const { items } = instance.getTheme(season);
			expect(items).toHaveLength(imagesCount);
			for (const item of items) {
				const file = item.image.replace("modules/MMM-Seasons/", "");
				expect(fs.existsSync(path.join(__dirname, "..", file))).toBe(true);
			}
		});
	});

	describe("normalizeMovement", () => {
		test.each(["long around", "long arround", "longAround", "long-around"])("accepts '%s'", (movement) => {
			expect(createInstance().normalizeMovement(movement)).toBe("long-around");
		});

		test("warns about an unknown movement and uses downwards", () => {
			expect(createInstance().normalizeMovement("sideways")).toBe("downwards");
			expect(global.Log.warn).toHaveBeenCalledTimes(1);
		});
	});

	test("pickItem respects the weights", () => {
		const items = [{ weight: 1 }, { weight: 3 }];
		const random = jest.spyOn(Math, "random");
		random.mockReturnValue(0.24);
		expect(createInstance().pickItem(items)).toBe(items[0]);
		random.mockReturnValue(0.26);
		expect(createInstance().pickItem(items)).toBe(items[1]);
	});

	describe("getDom", () => {
		const render = (config, theme) => {
			const instance = createInstance(config);
			instance.currentTheme = theme;
			return instance.getDom();
		};

		test.each([
			["spring", 30], ["summer", 25], ["fall", 40], ["winter", 100], ["halloween", 20], ["newYear", 40],
		])("%s shows %i particles", (theme, count) => {
			const wrapper = render({}, theme);
			expect(wrapper.className).toBe(`wrapper ${theme}`);
			expect(wrapper.querySelectorAll(".particle > .particle-sway > .particle-spin > .particle-content")).toHaveLength(count);
		});

		test("density multiplies the particle count", () => {
			expect(render({ density: 0.5 }, "fall").children).toHaveLength(20);
		});

		test("shows nothing without particles to choose from", () => {
			expect(render({ seasons: { fall: { emojis: [] } } }, "fall").children).toHaveLength(0);
			expect(render({ seasons: { fall: { particleCount: 0 } } }, "fall").children).toHaveLength(0);
		});

		test("images are set as background", () => {
			const content = render({}, "winter").querySelector(".particle-content");
			expect(content.style.backgroundImage).toMatch(/modules\/MMM-Seasons\/images\/winter\/winter[123]\.png/);
			expect(content.textContent).toBe("");
		});

		test.each(["bob's-leaf.png", "a\"b.png"])("image names with quotes are shown: %s", (name) => {
			const content = render({ seasons: { fall: { images: [`my-images/${name}`] } } }, "fall").querySelector(".particle-content");
			// compare unescaped, as the serialization may escape quotes
			expect(content.style.backgroundImage.replace(/\\/g, "")).toContain(`my-images/${name}`);
		});

		test("emojis are rendered as text, not HTML", () => {
			const wrapper = render({ seasons: { fall: { emojis: ["<b>x</b>"] } } }, "fall");
			expect(wrapper.querySelector("b")).toBeNull();
			expect(wrapper.querySelector(".particle-content").textContent).toBe("<b>x</b>");
		});

		test.each(["around", "long around"])("'%s' particles get a new place on every round", (movement) => {
			const particle = render({ seasons: { fall: { movement } } }, "fall").firstChild;
			jest.spyOn(Math, "random").mockReturnValue(0.5);
			particle.style.top = "1vh";
			// the event bubbles up from the inner animations, only the particle's own counts
			particle.firstChild.dispatchEvent(new Event("animationiteration", { bubbles: true }));
			expect(particle.style.top).toBe("1vh");
			particle.dispatchEvent(new Event("animationiteration"));
			expect(particle.style.top).not.toBe("1vh");
		});
	});

	test("start redraws only when the theme changes", () => {
		jest.useFakeTimers();
		jest.setSystemTime(new Date(2026, 4, 31, 22, 30));
		const instance = createInstance();
		instance.start();
		expect(instance.currentTheme).toBe("spring");

		jest.advanceTimersByTime(60 * 60 * 1000); // 23:30
		expect(instance.updateDom).not.toHaveBeenCalled();

		jest.advanceTimersByTime(60 * 60 * 1000); // 00:30 on 1 June
		expect(instance.currentTheme).toBe("summer");
		expect(instance.updateDom).toHaveBeenCalledTimes(1);
	});
});
