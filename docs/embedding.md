# Embed a card in a course

Each built card is one HTML file with no outside dependencies. It runs from a hard disk, a web server, or a learning platform.

## A web page or a course site

```html
<iframe src="https://jserrano-csic.github.io/living-models/michaelis-menten.html"
        width="100%" height="1250" style="border:0" title="Enzyme kinetics"></iframe>
```

## A preset for a lecture

The page address stores the slider values after `#`. Set the sliders, press **Copy a link to these settings**, and paste the link into your slides. For example:

```
michaelis-menten.html#S=400&E0=10
```

## Moodle, Canvas, and similar platforms

Upload the HTML file as a course file. Link to it, or embed it with the iframe above. Some platforms block scripts inside uploaded files. In that case, host the file on a course web page and embed it from there.

## Jupyter

```python
from IPython.display import IFrame
IFrame("dist/sir-epidemic.html", width="100%", height=1250)
```

## Offline use

Copy the `dist/` folder to a memory stick. Open `index.html` in any modern browser. Nothing needs a network connection.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` builds the cards on every push to `main`. It copies the built pages to a branch called `gh-pages`. In **Settings → Pages**, set **Source** to **Deploy from a branch**, then choose the branch `gh-pages` and the folder `/ (root)`.
