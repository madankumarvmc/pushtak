frappe.ui.form.on('Job Application', {
	refresh: function(frm) {
		if (!frm.doc.token || frm.doc.__islocal) return;

		const frappe_host = window.location.origin;
		const page_url = `${frappe_host}/apply/${frm.doc.slug}`;
		const embed_snippet = `<script\n  src="${frappe_host}/assets/apply_me/js/widget.js"\n  data-token="${frm.doc.token}"\n  data-host="${frappe_host}">\n<\/script>`;

		const html = `
			<div style="padding: 8px 0 16px 0;">
				<div style="margin-bottom: 16px;">
					<label style="font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Hosted Page URL</label>
					<div style="display: flex; gap: 8px; margin-top: 6px; align-items: center;">
						<input
							readonly
							value="${page_url}"
							style="flex: 1; padding: 7px 10px; border: 1px solid var(--border-color); border-radius: 6px; font-family: monospace; font-size: 13px; background: var(--control-bg); color: var(--text-color);"
						/>
						<button
							onclick="navigator.clipboard.writeText('${page_url}').then(() => frappe.show_alert({message: 'URL copied!', indicator: 'green'}, 2))"
							style="padding: 7px 14px; background: var(--primary); color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 13px; white-space: nowrap;"
						>
							Copy URL
						</button>
						<a href="${page_url}" target="_blank"
							style="padding: 7px 14px; background: var(--fg-color); border: 1px solid var(--border-color); border-radius: 6px; cursor: pointer; font-size: 13px; text-decoration: none; color: var(--text-color); white-space: nowrap;"
						>
							Open ↗
						</a>
					</div>
				</div>

				<div>
					<label style="font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em;">Embed Code</label>
					<div style="margin-top: 6px; background: #1e1e2e; border-radius: 8px; padding: 14px 16px; position: relative;">
						<pre style="margin: 0; color: #cdd6f4; font-size: 12px; white-space: pre-wrap; word-break: break-all; font-family: 'Courier New', monospace;">${embed_snippet}</pre>
						<button
							onclick="navigator.clipboard.writeText(\`${embed_snippet}\`).then(() => frappe.show_alert({message: 'Embed code copied!', indicator: 'green'}, 2))"
							style="position: absolute; top: 10px; right: 10px; padding: 4px 10px; background: #4f46e5; color: white; border: none; border-radius: 5px; cursor: pointer; font-size: 11px;"
						>
							Copy
						</button>
					</div>
				</div>
			</div>
		`;

		frm.get_field('embed_section').$wrapper.html(html);
	}
});
