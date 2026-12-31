# Include at server scope instead of the previous exact /mcp location.
# Only a public page read may open the guide. MCP POSTs, SSE probes and
# requests with session, authorization or origin headers stay on the API.
location = /mcp {
    set $skylane_guide "";
    if ($http_accept = "") { set $skylane_guide text; }
    if ($http_accept ~* "text/plain|\*/\*") { set $skylane_guide text; }
    if ($http_accept ~* "text/html") { set $skylane_guide html; }
    if ($http_accept ~* "text/markdown") { set $skylane_guide markdown; }
    if ($http_accept ~* "text/event-stream") { set $skylane_guide ""; }
    if ($request_method !~ ^(GET|HEAD)$) { set $skylane_guide ""; }
    set $skylane_protocol_headers "$http_authorization$http_origin$http_mcp_protocol_version$http_mcp_session_id$http_mcp_method$http_mcp_name$http_last_event_id";
    if ($skylane_protocol_headers != "") { set $skylane_guide ""; }

    set $skylane_doc_link '<https://skylane.cn/docs/api/airspace-mcp.md>; rel="service-doc"; type="text/markdown", <https://skylane.cn/docs/api/mcp.html>; rel="service-doc"; type="text/html"';
    if ($host != skylane.cn) {
        set $skylane_guide "";
        set $skylane_doc_link "";
    }
    add_header Link $skylane_doc_link always;
    if ($skylane_guide = html) {
        add_header Link $skylane_doc_link;
        add_header Cache-Control no-store;
        add_header Vary Accept;
        return 302 https://skylane.cn/docs/api/mcp.html;
    }
    if ($skylane_guide = markdown) { rewrite ^ /docs/api/airspace-mcp.md? last; }
    if ($skylane_guide = text) { rewrite ^ /docs/api/mcp.txt? last; }

    proxy_pass http://127.0.0.1:7010;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Authorization $http_authorization;
    proxy_read_timeout 40s;
    proxy_cache off;
    proxy_buffering off;
}

location = /docs/api/mcp.txt {
    root /DK-STAR/Frontend/dist;
    charset utf-8;
    add_header Cache-Control no-store;
    add_header Vary Accept;
    add_header Link '<https://skylane.cn/docs/api/airspace-mcp.md>; rel="service-doc"; type="text/markdown"';
}

location = /docs/api/airspace-mcp.md {
    root /DK-STAR/Frontend/dist;
    types { text/markdown md; }
    charset_types text/markdown;
    charset utf-8;
    add_header Cache-Control no-store;
    add_header Vary Accept;
}
