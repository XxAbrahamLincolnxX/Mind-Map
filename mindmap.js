/* Mind Map v1 — Vanilla + SVG + D3-force
   - Root + categories + posts
   - Curved branches
   - Hover/focus glow + “+ branch”
   - Add node popover
   - Keyboard accessible (Tab / Enter)
   - Routing convention:
     - Posts:     /posts/<slug>
     - Categories /posts/<category-slug>/
*/

(() => {
    const svg = d3.select("#mindmap");
    const recenterBtn = document.getElementById("recenterBtn");
    const demoAddBtn = document.getElementById("demoAddBtn");
  
    const popover = document.getElementById("popover");
    const popoverForm = document.getElementById("popoverForm");
    const popoverClose = document.getElementById("popoverClose");
    const popoverCancel = document.getElementById("popoverCancel");
    const nodeTitleInput = document.getElementById("nodeTitle");
    const nodeHrefInput = document.getElementById("nodeHref");
    const popoverMeta = document.getElementById("popoverMeta");
  
    const ROOT_ID = "root";
    const TYPES = { ROOT: "root", CATEGORY: "category", POST: "post" };
  
    // ====== Graph State ======
    const nodes = [];
    const links = [];
  
    // Popover “pending parent”
    let addParentId = null;
  
    // D3 Simulation
    let simulation = null;
    let width = 0;
    let height = 0;
    let center = { x: 0, y: 0 };
  
    // Stable category layout (angles)
    const categoryAngles = new Map(); // categoryId -> angle radians
  
    // ====== Utilities ======
    function uid(prefix = "n") {
      return `${prefix}-${Math.random().toString(16).slice(2)}-${Date.now().toString(16)}`;
    }
  
    function slugify(input) {
      return String(input)
        .toLowerCase()
        .trim()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    }
  
    function postHrefFromTitle(title) {
      return `/posts/${slugify(title)}`;
    }
  
    function categoryHrefFromTitle(title) {
      // Optional category index convention
      return `/posts/${slugify(title)}/`;
    }
  
    function ensureUniquePostHref(baseTitle) {
      const base = postHrefFromTitle(baseTitle);
      let href = base;
      let i = 2;
      const hrefSet = new Set(nodes.map(n => n.href).filter(Boolean));
      while (hrefSet.has(href)) {
        href = `${base}-${i}`;
        i++;
      }
      return href;
    }
  
    function getNode(id) {
      return nodes.find(n => n.id === id);
    }
  
    function addNode({ id, type, title, href, parentId, categoryId }) {
      const node = {
        id: id ?? uid("node"),
        type,
        title,
        href: href ?? null,
        parentId: parentId ?? null,
        categoryId: categoryId ?? null,
        depth: 0,
        x: 0, y: 0
      };
      nodes.push(node);
  
      if (parentId) {
        links.push({ source: parentId, target: node.id, kind: "branch" });
      }
  
      return node;
    }
  
    // ====== Seed Data ======
    function seed() {
      nodes.length = 0;
      links.length = 0;
  
      addNode({
        id: ROOT_ID,
        type: TYPES.ROOT,
        title: "Core Orb",
        href: "/posts/bio", // placeholder until you decide
        parentId: null,
        categoryId: null
      });
  
      // Categories
      const categories = [
        { id: "cat-design", title: "Design" },
        { id: "cat-dev", title: "Development" },
        { id: "cat-notes", title: "Notes" },
        { id: "cat-aquarium", title: "Aquarium" },
      ];
  
      for (const c of categories) {
        addNode({
          id: c.id,
          type: TYPES.CATEGORY,
          title: c.title,
          href: categoryHrefFromTitle(c.title),
          parentId: ROOT_ID,
          categoryId: c.id
        });
      }
  
      // Posts (attach to categories) — now using /posts/<slug>
      addNode({
        id: "p-portfolio",
        type: TYPES.POST,
        title: "Portfolio Direction",
        href: postHrefFromTitle("Portfolio Direction"),
        parentId: "cat-design",
        categoryId: "cat-design"
      });
  
      addNode({
        id: "p-ui-system",
        type: TYPES.POST,
        title: "UI System Notes",
        href: postHrefFromTitle("UI System Notes"),
        parentId: "cat-design",
        categoryId: "cat-design"
      });
  
      addNode({
        id: "p-js-patterns",
        type: TYPES.POST,
        title: "JS Patterns",
        href: postHrefFromTitle("JS Patterns"),
        parentId: "cat-dev",
        categoryId: "cat-dev"
      });
  
      addNode({
        id: "p-phaser",
        type: TYPES.POST,
        title: "Phaser Experiments",
        href: postHrefFromTitle("Phaser Experiments"),
        parentId: "cat-dev",
        categoryId: "cat-dev"
      });
  
      addNode({
        id: "p-learning",
        type: TYPES.POST,
        title: "Learning Log",
        href: postHrefFromTitle("Learning Log"),
        parentId: "cat-notes",
        categoryId: "cat-notes"
      });
  
      addNode({
        id: "p-mindpalace",
        type: TYPES.POST,
        title: "Mind Palace Concepts",
        href: postHrefFromTitle("Mind Palace Concepts"),
        parentId: "cat-notes",
        categoryId: "cat-notes"
      });
  
      addNode({
        id: "p-walstad",
        type: TYPES.POST,
        title: "Walstad Setup",
        href: postHrefFromTitle("Walstad Setup"),
        parentId: "cat-aquarium",
        categoryId: "cat-aquarium"
      });
  
      addNode({
        id: "p-otos",
        type: TYPES.POST,
        title: "Oto Notes",
        href: postHrefFromTitle("Oto Notes"),
        parentId: "cat-aquarium",
        categoryId: "cat-aquarium"
      });
  
      // Rabbit hole chain example
      addNode({
        id: "p-mindpalace-2",
        type: TYPES.POST,
        title: "Branch Logic v1",
        href: postHrefFromTitle("Branch Logic v1"),
        parentId: "p-mindpalace",
        categoryId: "cat-notes"
      });
  
      computeDepths();
      assignCategoryAngles();
    }
  
    function computeDepths() {
      const byId = new Map(nodes.map(n => [n.id, n]));
      const root = byId.get(ROOT_ID);
      if (root) root.depth = 0;
  
      const q = [ROOT_ID];
      const seen = new Set([ROOT_ID]);
      while (q.length) {
        const id = q.shift();
        const parent = byId.get(id);
        const children = nodes.filter(n => n.parentId === id);
        for (const child of children) {
          child.depth = (parent?.depth ?? 0) + 1;
          if (!seen.has(child.id)) {
            seen.add(child.id);
            q.push(child.id);
          }
        }
      }
  
      for (const n of nodes) {
        if (n.id !== ROOT_ID && n.parentId == null) n.depth = 1;
      }
    }
  
    function assignCategoryAngles() {
      const cats = nodes.filter(n => n.type === TYPES.CATEGORY);
      const N = Math.max(1, cats.length);
  
      cats.sort((a, b) => a.title.localeCompare(b.title));
  
      const start = (-150 * Math.PI) / 180;
      const span = (300 * Math.PI) / 180;
  
      cats.forEach((c, i) => {
        const a = start + (span * (i / Math.max(1, N - 1)));
        categoryAngles.set(c.id, a);
      });
    }
  
    function categoryAngleFor(node) {
      if (!node.categoryId) return null;
      return categoryAngles.get(node.categoryId) ?? null;
    }
  
    function curvedPath(d) {
      const s = d.source;
      const t = d.target;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const mx = (s.x + t.x) / 2;
      const my = (s.y + t.y) / 2;
  
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
  
      const depthBias = (t.depth ?? 1) * 2.0;
      const curve = Math.min(32, 10 + depthBias);
  
      const cx = mx + nx * curve;
      const cy = my + ny * curve;
  
      return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${t.x.toFixed(2)} ${t.y.toFixed(2)}`;
    }
  
    function desiredRadiusFor(node) {
      if (node.type === TYPES.ROOT) return 0;
      if (node.type === TYPES.CATEGORY) return 140;
      return 220 + (node.depth - 2) * 90;
    }
  
    function radialLaneForce(strength = 0.06) {
      function force(alpha) {
        for (const n of nodes) {
          if (n.type === TYPES.ROOT) continue;
          const a = categoryAngleFor(n);
          if (a == null) continue;
  
          const r = desiredRadiusFor(n);
          const tx = center.x + r * Math.cos(a);
          const ty = center.y + r * Math.sin(a);
  
          n.vx += (tx - n.x) * strength * alpha;
          n.vy += (ty - n.y) * strength * alpha;
        }
      }
      force.initialize = () => {};
      return force;
    }
  
    function anchorRootForce(strength = 0.12) {
      function force(alpha) {
        const root = getNode(ROOT_ID);
        if (!root) return;
        root.vx += (center.x - root.x) * strength * alpha;
        root.vy += (center.y - root.y) * strength * alpha;
      }
      force.initialize = () => {};
      return force;
    }
  
    // ====== SVG Setup ======
    const defs = svg.append("defs");
    const filter = defs.append("filter").attr("id", "softGlow");
    filter.append("feGaussianBlur").attr("stdDeviation", "3").attr("result", "blur");
    const merge = filter.append("feMerge");
    merge.append("feMergeNode").attr("in", "blur");
    merge.append("feMergeNode").attr("in", "SourceGraphic");
  
    const gLinks = svg.append("g").attr("class", "links");
    const gNodes = svg.append("g").attr("class", "nodes");
  
    function render() {
      const linkSel = gLinks.selectAll("path.link")
        .data(links, d => `${d.source}-${d.target}`);
  
      linkSel.exit().remove();
  
      const linkEnter = linkSel.enter()
        .append("path")
        .attr("class", "link");
  
      const linkMerged = linkEnter.merge(linkSel);
  
      const nodeSel = gNodes.selectAll("g.node-group")
        .data(nodes, d => d.id);
  
      nodeSel.exit().remove();
  
      const nodeEnter = nodeSel.enter()
        .append("g")
        .attr("class", "node-group")
        .attr("data-type", d => d.type);
  
      nodeEnter.append("circle")
        .attr("class", "node-focus-ring")
        .attr("r", d => nodeRadius(d) + 8);
  
      nodeEnter.append("circle")
        .attr("class", "node-circle")
        .attr("r", d => nodeRadius(d));
  
      nodeEnter.append("text")
        .attr("class", "node-label")
        .attr("text-anchor", "middle")
        .attr("dy", d => nodeRadius(d) + 18)
        .text(d => d.title);
  
      const addG = nodeEnter.append("g")
        .attr("class", "add-branch");
  
      addG.append("foreignObject")
        .attr("width", 32)
        .attr("height", 32)
        .attr("x", d => nodeRadius(d) - 10)
        .attr("y", d => -nodeRadius(d) - 18)
        .append("xhtml:button")
        .attr("class", "add-branch-btn")
        .attr("type", "button")
        .attr("aria-label", d => `Add branch from ${d.title}`)
        .html("+")
        .on("click", (event, d) => {
          event.stopPropagation();
          openPopoverFor(d.id, { x: d.x, y: d.y });
        });
  
      nodeEnter.append("foreignObject")
        .attr("class", "node-hit")
        .attr("width", d => Math.max(44, nodeRadius(d) * 2 + 18))
        .attr("height", d => Math.max(44, nodeRadius(d) * 2 + 18))
        .attr("x", d => -Math.max(44, nodeRadius(d) * 2 + 18) / 2)
        .attr("y", d => -Math.max(44, nodeRadius(d) * 2 + 18) / 2)
        .append("xhtml:button")
        .attr("type", "button")
        .style("width", "100%")
        .style("height", "100%")
        .style("border", "0")
        .style("background", "transparent")
        .style("borderRadius", "999px")
        .style("cursor", "pointer")
        .attr("aria-label", d => `${d.title}${d.href ? `, open ${d.href}` : ""}`)
        .on("click", (event, d) => {
          event.stopPropagation();
          handleNodeActivate(d);
        })
        .on("keydown", (event, d) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleNodeActivate(d);
          }
        })
        .on("focus", (event) => {
          d3.select(event.currentTarget.closest(".node-group")).classed("is-hot", true);
        })
        .on("blur", (event) => {
          d3.select(event.currentTarget.closest(".node-group")).classed("is-hot", false);
        });
  
      const nodeMerged = nodeEnter.merge(nodeSel);
  
      nodeMerged
        .on("mouseenter", function() { d3.select(this).classed("is-hot", true); })
        .on("mouseleave", function() { d3.select(this).classed("is-hot", false); });
  
      function ticked() {
        linkMerged.attr("d", curvedPath);
        nodeMerged.attr("transform", d => `translate(${d.x},${d.y})`);
      }
  
      startSimulation(ticked);
    }
  
    function nodeRadius(d) {
      if (d.type === TYPES.ROOT) return 34;
      if (d.type === TYPES.CATEGORY) return 22;
      return 18;
    }
  
    function startSimulation(onTick) {
      if (simulation) simulation.stop();
  
      const rect = svg.node().getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      center = { x: width / 2, y: height / 2 };
  
      for (const n of nodes) {
        if (!Number.isFinite(n.x) || !Number.isFinite(n.y) || (n.x === 0 && n.y === 0)) {
          n.x = center.x + (Math.random() - 0.5) * 30;
          n.y = center.y + (Math.random() - 0.5) * 30;
        }
      }
  
      const linkForce = d3.forceLink(links)
        .id(d => d.id)
        .distance(l => {
          const t = typeof l.target === "object" ? l.target : getNode(l.target);
          const s = typeof l.source === "object" ? l.source : getNode(l.source);
          if (!t || !s) return 120;
          if (t.type === TYPES.CATEGORY) return 140;
          return 120 + Math.min(120, (t.depth - 1) * 30);
        })
        .strength(0.12);
  
      simulation = d3.forceSimulation(nodes)
        .force("link", linkForce)
        .force("charge", d3.forceManyBody().strength(-180))
        .force("collide", d3.forceCollide().radius(d => nodeRadius(d) + 18).iterations(2))
        .force("center", d3.forceCenter(center.x, center.y))
        .force("lane", radialLaneForce(0.085))
        .force("anchorRoot", anchorRootForce(0.25))
        .alpha(1)
        .alphaDecay(0.045)
        .velocityDecay(0.38)
        .on("tick", onTick);
    }
  
    // ====== Navigation / Activation ======
    function handleNodeActivate(node) {
      closePopover();
  
      if (simulation) simulation.alphaTarget(0.10).restart();
      window.setTimeout(() => {
        if (simulation) simulation.alphaTarget(0);
  
        if (node.href) {
          window.location.href = node.href;
        } else {
          console.log("Open node:", node);
        }
      }, 120);
    }
  
    // ====== Popover: Add Branch ======
    function openPopoverFor(parentId, pos) {
      addParentId = parentId;
      const parent = getNode(parentId);
  
      const rect = svg.node().getBoundingClientRect();
      const x = rect.left + pos.x + 14;
      const y = rect.top + pos.y - 10;
  
      popover.style.left = `${clamp(x, 14, window.innerWidth - 340)}px`;
      popover.style.top  = `${clamp(y, 64, window.innerHeight - 220)}px`;
  
      const cat = parent?.categoryId ? getNode(parent.categoryId) : null;
      const catName = cat?.title ?? (parent?.type === TYPES.CATEGORY ? parent.title : "—");
      popoverMeta.textContent = `Parent: ${parent?.title ?? "—"} • Category: ${catName}`;
  
      nodeTitleInput.value = "";
      nodeHrefInput.value = "";
  
      popover.classList.add("is-open");
      popover.setAttribute("aria-hidden", "false");
      window.setTimeout(() => nodeTitleInput.focus(), 0);
    }
  
    function closePopover() {
      popover.classList.remove("is-open");
      popover.setAttribute("aria-hidden", "true");
      addParentId = null;
    }
  
    function clamp(v, min, max) {
      return Math.max(min, Math.min(max, v));
    }
  
    popoverClose.addEventListener("click", closePopover);
    popoverCancel.addEventListener("click", closePopover);
  
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePopover();
    });
  
    // Submit creates a new node connected to addParentId
    popoverForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!addParentId) return;
  
      const parent = getNode(addParentId);
      const title = nodeTitleInput.value.trim();
      const hrefRaw = nodeHrefInput.value.trim();
  
      if (!title) return;
  
      // Parent → new node type/category logic
      let type = TYPES.POST;
      let categoryId = parent?.categoryId ?? null;
  
      if (parent?.type === TYPES.ROOT) {
        type = TYPES.CATEGORY;
        categoryId = null;
      } else if (parent?.type === TYPES.CATEGORY) {
        type = TYPES.POST;
        categoryId = parent.id;
      } else {
        type = TYPES.POST;
        categoryId = parent?.categoryId ?? null;
      }
  
      // Auto-generate href if user leaves it blank
      let hrefFinal = hrefRaw || null;
      if (!hrefFinal) {
        if (type === TYPES.POST) hrefFinal = ensureUniquePostHref(title);
        if (type === TYPES.CATEGORY) hrefFinal = categoryHrefFromTitle(title);
      }
  
      const newNode = addNode({
        id: uid(type === TYPES.CATEGORY ? "cat" : "post"),
        type,
        title,
        href: hrefFinal,
        parentId: addParentId,
        categoryId: type === TYPES.CATEGORY ? null : categoryId
      });
  
      // If we created a category, it should become its own categoryId
      if (newNode.type === TYPES.CATEGORY) {
        newNode.categoryId = newNode.id;
        // Optional: categories should have a category index href
        if (!newNode.href) newNode.href = categoryHrefFromTitle(newNode.title);
      }
  
      computeDepths();
      assignCategoryAngles();
  
      closePopover();
  
      if (parent) {
        newNode.x = parent.x + (Math.random() - 0.5) * 50;
        newNode.y = parent.y + (Math.random() - 0.5) * 50;
      }
  
      render();
  
      if (simulation) simulation.alpha(0.9).restart();
    });
  
    // ====== Controls ======
    recenterBtn.addEventListener("click", () => {
      closePopover();
      if (simulation) {
        for (const n of nodes) {
          if (n.id === ROOT_ID) continue;
          n.vx += (center.x - n.x) * 0.02;
          n.vy += (center.y - n.y) * 0.02;
        }
        simulation.alpha(0.7).restart();
      }
    });
  
    demoAddBtn.addEventListener("click", () => {
      const candidates = nodes.filter(n => n.type !== TYPES.ROOT);
      const parent = candidates[Math.floor(Math.random() * candidates.length)];
      if (!parent) return;
  
      openPopoverFor(parent.id, { x: parent.x, y: parent.y });
      nodeTitleInput.value = `New Thought ${Math.floor(Math.random() * 100)}`;
      nodeHrefInput.value = ""; // leave blank to test auto /posts/<slug>
      nodeTitleInput.select();
    });
  
    // Resize handling
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (simulation) {
          const rect = svg.node().getBoundingClientRect();
          width = rect.width;
          height = rect.height;
          center = { x: width / 2, y: height / 2 };
          simulation.force("center", d3.forceCenter(center.x, center.y));
          simulation.alpha(0.5).restart();
        }
      }, 120);
    });
  
    // Click outside popover closes it
    document.addEventListener("click", (e) => {
      if (!popover.classList.contains("is-open")) return;
      const isInside = popover.contains(e.target);
      if (!isInside) closePopover();
    });
  
    // ====== Boot ======
    seed();
    render();
  })();