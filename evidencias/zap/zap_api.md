# ZAP Scanning Report

ZAP by [Checkmarx](https://checkmarx.com/).


## Summary of Alerts

| Risk Level | Number of Alerts |
| --- | --- |
| High | 0 |
| Medium | 3 |
| Low | 7 |
| Informational | 4 |




## Insights

| Level | Reason | Site | Description | Statistic |
| --- | --- | --- | --- | --- |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of responses with status code 2xx | 33 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of responses with status code 3xx | 22 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of responses with status code 4xx | 44 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of endpoints with content type application/json | 14 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of endpoints with content type text/html | 85 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of endpoints with method GET | 85 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of endpoints with method POST | 14 % |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Count of total endpoints | 7    |
| Info | Informational | https://6xwicled3b.execute-api.us-east-1.amazonaws.com | Percentage of slow responses | 11 % |







## Alerts

| Name | Risk Level | Number of Instances |
| --- | --- | --- |
| Content Security Policy (CSP) Header Not Set | Medium | 5 |
| Multiple X-Frame-Options Header Entries | Medium | 3 |
| Sub Resource Integrity Attribute Missing | Medium | Systemic |
| Cookie No HttpOnly Flag | Low | 3 |
| Cookie Without Secure Flag | Low | 3 |
| Cross-Domain JavaScript Source File Inclusion | Low | Systemic |
| Cross-Origin-Embedder-Policy Header Missing or Invalid | Low | 3 |
| Cross-Origin-Resource-Policy Header Missing or Invalid | Low | 3 |
| Permissions Policy Header Not Set | Low | 5 |
| Strict-Transport-Security Header Not Set | Low | Systemic |
| Authentication Request Identified | Informational | 1 |
| Non-Storable Content | Informational | 5 |
| Session Management Response Identified | Informational | 3 |
| Storable and Cacheable Content | Informational | 3 |




## Alert Detail



### [ Content Security Policy (CSP) Header Not Set ](https://www.zaproxy.org/docs/alerts/10038/)



##### Medium (High)

### Description

Content Security Policy (CSP) is an added layer of security that helps to detect and mitigate certain types of attacks, including Cross Site Scripting (XSS) and data injection attacks. These attacks are used for everything from data theft to site defacement or distribution of malware. CSP provides a set of standard HTTP headers that allow website owners to declare approved sources of content that browsers should be allowed to load on that page — covered types are JavaScript, CSS, HTML frames, fonts, images and embeddable objects such as Java applets, ActiveX, audio and video files.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``


Instances: 5

### Solution

Ensure that your web server, application server, load balancer, etc. is configured to set the Content-Security-Policy header.

### Reference


* [ https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP ](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)
* [ https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html ](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)
* [ https://www.w3.org/TR/CSP/ ](https://www.w3.org/TR/CSP/)
* [ https://w3c.github.io/webappsec-csp/ ](https://w3c.github.io/webappsec-csp/)
* [ https://web.dev/articles/csp ](https://web.dev/articles/csp)
* [ https://caniuse.com/#feat=contentsecuritypolicy ](https://caniuse.com/#feat=contentsecuritypolicy)
* [ https://content-security-policy.com/ ](https://content-security-policy.com/)


#### CWE Id: [ 693 ](https://cwe.mitre.org/data/definitions/693.html)


#### WASC Id: 15

#### Source ID: 3

### [ Multiple X-Frame-Options Header Entries ](https://www.zaproxy.org/docs/alerts/10020/)



##### Medium (Medium)

### Description

X-Frame-Options (XFO) headers were found, a response with multiple XFO header entries may not be predictably treated by all user-agents.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `x-frame-options`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `x-frame-options`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `x-frame-options`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``


Instances: 3

### Solution

Ensure only a single X-Frame-Options header is present in the response.

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7034 ](https://datatracker.ietf.org/doc/html/rfc7034)


#### CWE Id: [ 1021 ](https://cwe.mitre.org/data/definitions/1021.html)


#### WASC Id: 15

#### Source ID: 3

### [ Sub Resource Integrity Attribute Missing ](https://www.zaproxy.org/docs/alerts/90003/)



##### Medium (High)

### Description

The integrity attribute is missing on a script or link tag served by an external server. The integrity tag prevents an attacker who have gained access to this server from injecting a malicious content.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `<link href="https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.css?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Credential=[REDACTADO]&amp;X-Amz-Date=20261201T131618Z&amp;X-Amz-Expires=3600&amp;X-Amz-SignedHeaders=host&amp;X-Amz-Security-Token=[REDACTADO]&amp;X-Amz-Signature=[REDACTADO]" rel="stylesheet">`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `<script src="https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.js?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Credential=[REDACTADO]&amp;X-Amz-Date=20261201T131618Z&amp;X-Amz-Expires=3600&amp;X-Amz-SignedHeaders=host&amp;X-Amz-Security-Token=[REDACTADO]&amp;X-Amz-Signature=[REDACTADO]"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">`
  * Other Info: ``

Instances: Systemic


### Solution

Provide a valid integrity attribute to the tag.

### Reference


* [ https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity ](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity)


#### CWE Id: [ 345 ](https://cwe.mitre.org/data/definitions/345.html)


#### WASC Id: 15

#### Source ID: 3

### [ Cookie No HttpOnly Flag ](https://www.zaproxy.org/docs/alerts/10010/)



##### Low (Medium)

### Description

A cookie has been set without the HttpOnly flag, which means that the cookie can be accessed by JavaScript. If a malicious script can be run on this page then the cookie will be accessible and can be transmitted to another site. If this is a session cookie then session hijacking may be possible.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``


Instances: 3

### Solution

Ensure that the HttpOnly flag is set for all cookies.

### Reference


* [ https://owasp.org/www-community/HttpOnly ](https://owasp.org/www-community/HttpOnly)


#### CWE Id: [ 1004 ](https://cwe.mitre.org/data/definitions/1004.html)


#### WASC Id: 13

#### Source ID: 3

### [ Cookie Without Secure Flag ](https://www.zaproxy.org/docs/alerts/10011/)



##### Low (Medium)

### Description

A cookie has been set without the secure flag, which means that the cookie can be accessed via unencrypted connections.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `set-cookie: csrftoken`
  * Other Info: ``


Instances: 3

### Solution

Whenever a cookie contains sensitive information or is a session token, then it should always be passed using an encrypted channel. Ensure that the secure flag is set for cookies containing such sensitive information.

### Reference


* [ https://owasp.org/www-project-web-security-testing-guide/v41/4-Web_Application_Security_Testing/06-Session_Management_Testing/02-Testing_for_Cookies_Attributes.html ](https://owasp.org/www-project-web-security-testing-guide/v41/4-Web_Application_Security_Testing/06-Session_Management_Testing/02-Testing_for_Cookies_Attributes.html)


#### CWE Id: [ 614 ](https://cwe.mitre.org/data/definitions/614.html)


#### WASC Id: 13

#### Source ID: 3

### [ Cross-Domain JavaScript Source File Inclusion ](https://www.zaproxy.org/docs/alerts/10017/)



##### Low (Medium)

### Description

The page includes one or more script files from a third-party domain.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js`
  * Attack: ``
  * Evidence: `<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.js?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=[REDACTADO]&X-Amz-Date=20261201T131618Z&X-Amz-Expires=3600&X-Amz-SignedHeaders=host&X-Amz-Security-Token=[REDACTADO]&X-Amz-Signature=[REDACTADO]`
  * Attack: ``
  * Evidence: `<script src="https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.js?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Credential=[REDACTADO]&amp;X-Amz-Date=20261201T131618Z&amp;X-Amz-Expires=3600&amp;X-Amz-SignedHeaders=host&amp;X-Amz-Security-Token=[REDACTADO]&amp;X-Amz-Signature=[REDACTADO]"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js`
  * Attack: ``
  * Evidence: `<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.js?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=[REDACTADO]&X-Amz-Date=20261201T131618Z&X-Amz-Expires=3600&X-Amz-SignedHeaders=host&X-Amz-Security-Token=[REDACTADO]&X-Amz-Signature=[REDACTADO]`
  * Attack: ``
  * Evidence: `<script src="https://fitlife-eva4-116909126057.s3.amazonaws.com/static/fitlife/app.js?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Credential=[REDACTADO]&amp;X-Amz-Date=20261201T131618Z&amp;X-Amz-Expires=3600&amp;X-Amz-SignedHeaders=host&amp;X-Amz-Security-Token=[REDACTADO]&amp;X-Amz-Signature=[REDACTADO]"></script>`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js`
  * Attack: ``
  * Evidence: `<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>`
  * Other Info: ``

Instances: Systemic


### Solution

Ensure JavaScript source files are loaded from only trusted sources, and the sources can't be controlled by end users of the application.

### Reference



#### CWE Id: [ 829 ](https://cwe.mitre.org/data/definitions/829.html)


#### WASC Id: 15

#### Source ID: 3

### [ Cross-Origin-Embedder-Policy Header Missing or Invalid ](https://www.zaproxy.org/docs/alerts/90004/)



##### Low (Medium)

### Description

Cross-Origin-Embedder-Policy header is a response header that prevents a document from loading any cross-origin resources that don't explicitly grant the document permission (using CORP or CORS).

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `Cross-Origin-Embedder-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `Cross-Origin-Embedder-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `Cross-Origin-Embedder-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``


Instances: 3

### Solution

Ensure that the application/web server sets the Cross-Origin-Embedder-Policy header appropriately, and that it sets the Cross-Origin-Embedder-Policy header to 'require-corp' for documents.
If possible, ensure that the end user uses a standards-compliant and modern web browser that supports the Cross-Origin-Embedder-Policy header (https://caniuse.com/mdn-http_headers_cross-origin-embedder-policy).

### Reference


* [ https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy ](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)


#### CWE Id: [ 693 ](https://cwe.mitre.org/data/definitions/693.html)


#### WASC Id: 14

#### Source ID: 3

### [ Cross-Origin-Resource-Policy Header Missing or Invalid ](https://www.zaproxy.org/docs/alerts/90004/)



##### Low (Medium)

### Description

Cross-Origin-Resource-Policy header is an opt-in header designed to counter side-channels attacks like Spectre. Resource should be specifically set as shareable amongst different origins.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `Cross-Origin-Resource-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `Cross-Origin-Resource-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `Cross-Origin-Resource-Policy`
  * Attack: ``
  * Evidence: ``
  * Other Info: ``


Instances: 3

### Solution

Ensure that the application/web server sets the Cross-Origin-Resource-Policy header appropriately, and that it sets the Cross-Origin-Resource-Policy header to 'same-origin' for all web pages.
'same-site' is considered as less secured and should be avoided.
If resources must be shared, set the header to 'cross-origin'.
If possible, ensure that the end user uses a standards-compliant and modern web browser that supports the Cross-Origin-Resource-Policy header (https://caniuse.com/mdn-http_headers_cross-origin-resource-policy).

### Reference


* [ https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy ](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)


#### CWE Id: [ 693 ](https://cwe.mitre.org/data/definitions/693.html)


#### WASC Id: 14

#### Source ID: 3

### [ Permissions Policy Header Not Set ](https://www.zaproxy.org/docs/alerts/10063/)



##### Low (Medium)

### Description

Permissions Policy Header is an added layer of security that helps to restrict from unauthorized access or usage of browser/client features by web resources. This policy ensures the user privacy by limiting or specifying the features of the browsers can be used by the web resources. Permissions Policy provides a set of standard HTTP headers that allow website owners to limit which features of browsers can be used by the page such as camera, microphone, location, full screen etc.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``


Instances: 5

### Solution

Ensure that your web server, application server, load balancer, etc. is configured to set the Permissions-Policy header.

### Reference


* [ https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy ](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy)
* [ https://developer.chrome.com/blog/feature-policy/ ](https://developer.chrome.com/blog/feature-policy/)
* [ https://scotthelme.co.uk/a-new-security-header-feature-policy/ ](https://scotthelme.co.uk/a-new-security-header-feature-policy/)
* [ https://w3c.github.io/webappsec-feature-policy/ ](https://w3c.github.io/webappsec-feature-policy/)
* [ https://www.smashingmagazine.com/2018/12/feature-policy/ ](https://www.smashingmagazine.com/2018/12/feature-policy/)


#### CWE Id: [ 693 ](https://cwe.mitre.org/data/definitions/693.html)


#### WASC Id: 15

#### Source ID: 3

### [ Strict-Transport-Security Header Not Set ](https://www.zaproxy.org/docs/alerts/10035/)



##### Low (High)

### Description

HTTP Strict Transport Security (HSTS) is a web security policy mechanism whereby a web server declares that complying user agents (such as a web browser) are to interact with it using only secure HTTPS connections (i.e. HTTP layered over TLS/SSL). HSTS is an IETF standards track protocol and is specified in RFC 6797.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: ``

Instances: Systemic


### Solution

Ensure that your web server, application server, load balancer, etc. is configured to enforce Strict-Transport-Security.

### Reference


* [ https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Strict_Transport_Security_Cheat_Sheet.html ](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Strict_Transport_Security_Cheat_Sheet.html)
* [ https://owasp.org/www-community/Security_Headers ](https://owasp.org/www-community/Security_Headers)
* [ https://en.wikipedia.org/wiki/HTTP_Strict_Transport_Security ](https://en.wikipedia.org/wiki/HTTP_Strict_Transport_Security)
* [ https://caniuse.com/stricttransportsecurity ](https://caniuse.com/stricttransportsecurity)
* [ https://datatracker.ietf.org/doc/html/rfc6797 ](https://datatracker.ietf.org/doc/html/rfc6797)


#### CWE Id: [ 319 ](https://cwe.mitre.org/data/definitions/319.html)


#### WASC Id: 15

#### Source ID: 3

### [ Authentication Request Identified ](https://www.zaproxy.org/docs/alerts/10111/)



##### Informational (High)

### Description

The given request has been identified as an authentication request. The 'Other Info' field contains a set of key=value lines which identify any relevant fields. If the request is in a context which has an Authentication Method set to "Auto-Detect" then this rule will change the authentication to match the request identified.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `username`
  * Attack: ``
  * Evidence: `password`
  * Other Info: `userParam=username
userValue=ZAP
passwordParam=password
referer=https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/?next=/
csrfToken=csrfmiddlewaretoken`


Instances: 1

### Solution

This is an informational alert rather than a vulnerability and so there is nothing to fix.

### Reference


* [ https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/ ](https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/)



#### Source ID: 3

### [ Non-Storable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are not storable by caching components such as proxy servers. If the response does not contain sensitive, personal or user-specific information, it may benefit from being stored and cached, to improve performance.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `302`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `no-store`
  * Other Info: ``


Instances: 5

### Solution

The content may be marked as storable by ensuring that the following conditions are satisfied:
The request method must be understood by the cache and defined as being cacheable ("GET", "HEAD", and "POST" are currently defined as cacheable)
The response status code must be understood by the cache (one of the 1XX, 2XX, 3XX, 4XX, or 5XX response classes are generally understood)
The "no-store" cache directive must not appear in the request or response header fields
For caching by "shared" caches such as "proxy" caches, the "private" response directive must not appear in the response
For caching by "shared" caches such as "proxy" caches, the "Authorization" header field must not appear in the request, unless the response explicitly allows it (using one of the "must-revalidate", "public", or "s-maxage" Cache-Control response directives)
In addition to the conditions above, at least one of the following conditions must also be satisfied by the response:
It must contain an "Expires" header field
It must contain a "max-age" response directive
For "shared" caches such as "proxy" caches, it must contain a "s-maxage" response directive
It must contain a "Cache Control Extension" that allows it to be cached
It must have a status code that is defined as cacheable by default (200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501).

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3

### [ Session Management Response Identified ](https://www.zaproxy.org/docs/alerts/10112/)



##### Informational (Medium)

### Description

The given response has been identified as containing a session management token. The 'Other Info' field contains a set of header tokens that can be used in the Header Based Session Management Method. If the request is in a context which has a Session Management Method set to "Auto-Detect" then this rule will change the session management to use the tokens identified.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `csrftoken`
  * Other Info: `cookie:csrftoken`
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)`
  * Method: `GET`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `csrftoken`
  * Other Info: `cookie:csrftoken`
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/%3Fnext=/
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/login/ (next)(csrfmiddlewaretoken,next,password,username)`
  * Method: `POST`
  * Parameter: `csrftoken`
  * Attack: ``
  * Evidence: `csrftoken`
  * Other Info: `cookie:csrftoken`


Instances: 3

### Solution

This is an informational alert rather than a vulnerability and so there is nothing to fix.

### Reference


* [ https://www.zaproxy.org/docs/desktop/addons/authentication-helper/session-mgmt-id/ ](https://www.zaproxy.org/docs/desktop/addons/authentication-helper/session-mgmt-id/)



#### Source ID: 3

### [ Storable and Cacheable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are storable by caching components such as proxy servers, and may be retrieved directly from the cache, rather than from the origin server by the caching servers, in response to similar requests from other users. If the response data is sensitive, personal or user-specific, this may result in sensitive information being leaked. In some cases, this may even result in a user gaining complete control of the session of another user, depending on the configuration of the caching components in use in their environment. This is primarily an issue where "shared" caching servers such as "proxy" caches are configured on the local network. This configuration is typically found in corporate or educational environments, for instance.

* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/robots.txt`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`
* URL: https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml
  * Node Name: `https://6xwicled3b.execute-api.us-east-1.amazonaws.com/sitemap.xml`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: ``
  * Other Info: `In the absence of an explicitly specified caching lifetime directive in the response, a liberal lifetime heuristic of 1 year was assumed. This is permitted by rfc7234.`


Instances: 3

### Solution

Validate that the response does not contain sensitive, personal or user-specific information. If it does, consider the use of the following HTTP response headers, to limit, or prevent the content being stored and retrieved from the cache by another user:
Cache-Control: no-cache, no-store, must-revalidate, private
Pragma: no-cache
Expires: 0
This configuration directs both HTTP 1.0 and HTTP 1.1 compliant caching servers to not store the response, and to not retrieve the response (without validation) from the cache, in response to a similar request.

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3


