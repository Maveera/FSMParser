// Heuristic field -> FortiSIEM attribute suggestions. Only attributes present in the catalog
// can be proposed as standard; everything else becomes custom / unmapped / manual.

const ALIASES = {
  srcIpAddr: [
    'src',
    'srcip',
    'sourceip',
    'srcaddr',
    'sourceaddress',
    'clientip',
    'cip',
    'ipsrc',
    'saddr',
    'remoteip',
    'remoteaddr',
    'ipaddress',
    'callerip',
    'callingstationid',
    'sourceipaddress',
    'clientaddress',
    'ip_client',
    'ipclient',
  ],
  destIpAddr: [
    'dst',
    'dstip',
    'destip',
    'destinationip',
    'dstaddr',
    'destinationaddress',
    'serverip',
    'daddr',
    'dest',
    'destaddr',
    'vip',
    'ipdst',
    'destinationipaddress',
    'serveraddress',
    'localip',
  ],
  srcIpPort: ['srcport', 'sport', 'spt', 'sourceport', 'clientport', 'srcpt'],
  destIpPort: ['dstport', 'dport', 'dpt', 'destport', 'destinationport', 'serverport', 'dstpt', 'port'],
  ipProto: ['proto', 'protocol', 'ipproto', 'ipprotocol', 'transport'],
  user: [
    'user',
    'username',
    'usrname',
    'suser',
    'account',
    'accountname',
    'targetusername',
    'userid',
    'login',
    'subjectusername',
    'useridentity.username',
    'principal',
    'upn',
    'userprincipalname',
  ],
  hostName: [
    'hostname',
    'host',
    'computer',
    'computername',
    'devname',
    'devicename',
    'workstationname',
    'unithostname',
    'machine',
  ],
  srcName: ['shost', 'srchost', 'sourcehostname', 'clientname', 'srcname'],
  destName: ['dhost', 'dsthost', 'destinationhostname', 'servername', 'dstname'],
  srcMACAddr: ['srcmac', 'smac', 'sourcemac', 'sourcemacaddress'],
  destMACAddr: ['dstmac', 'dmac', 'destinationmac', 'destinationmacaddress'],
  hostMACAddr: ['mac', 'macaddress', 'hostmac'],
  eventSeverity: ['severity', 'sev', 'level', 'priority', 'severitylevel', 'risklevel'],
  eventName: ['eventname', 'name', 'event_name', 'alertname', 'eventdescription'],
  msg: ['msg', 'message', 'description', 'details', 'logmsg', 'text'],
  infoURL: ['url', 'requesturl', 'fullurl', 'uri', 'request', 'requesturi', 'requestedurl'],
  uriStem: ['uristem', 'path', 'urlpath', 'csuristem'],
  uriQuery: ['query', 'uriquery', 'querystring', 'csuriquery'],
  httpMethod: ['method', 'requestmethod', 'httpmethod', 'csmethod', 'verb'],
  httpStatusCode: [
    'statuscode',
    'httpstatus',
    'responsecode',
    'response_code',
    'scstatus',
    'httpstatuscode',
    'respcode',
  ],
  httpUserAgent: ['useragent', 'ua', 'requestclientapplication', 'csuseragent', 'agent', 'httpuseragent'],
  httpReferrer: ['referer', 'referrer', 'csreferer', 'requestcontext'],
  sentBytes64: ['sentbyte', 'sentbytes', 'bytesout', 'out', 'bytessent', 'txbytes', 'bytes_out'],
  recvBytes64: [
    'rcvdbyte',
    'rcvdbytes',
    'bytesin',
    'in',
    'bytesreceived',
    'rxbytes',
    'bytes_in',
    'recvbytes',
  ],
  sentPkts64: ['sentpkt', 'sentpkts', 'pktsout', 'packetssent'],
  recvPkts64: ['rcvdpkt', 'rcvdpkts', 'pktsin', 'packetsreceived'],
  policyName: ['policy', 'policyname', 'policy_name', 'securitypolicy', 'aclname'],
  policyId: ['policyid', 'ruleid', 'aclid'],
  ruleName: ['rule', 'rulename', 'rule_name'],
  srcIntfName: ['srcintf', 'srcinterface', 'inboundinterface', 'ingressinterface', 'fromzone'],
  destIntfName: ['dstintf', 'dstinterface', 'outboundinterface', 'egressinterface', 'tozone'],
  srcGeoCountry: ['srccountry', 'geolocation', 'geo_location', 'sourcecountry', 'country'],
  appName: ['app', 'application', 'appname', 'app_name'],
  appCategory: ['appcat', 'appcategory', 'applicationcategory'],
  serviceName: ['service', 'servicename', 'svc'],
  fileName: ['filename', 'fname', 'file', 'targetfilename'],
  filePath: ['filepath', 'fullpath', 'targetpath', 'objectname'],
  hashCode: ['hash', 'md5', 'sha1', 'sha256', 'filehash', 'filemd5', 'filesha256', 'checksum'],
  virusName: ['virus', 'virusname', 'malware', 'malwarename'],
  threatName: ['threat', 'threatname', 'threat_name', 'threatid'],
  attackName: ['attack', 'attackname', 'attack_type', 'attacktype', 'attackid'],
  sigId: ['sigid', 'signatureid', 'signature_id', 'sig_ids', 'sid', 'signature_ids'],
  procName: ['process', 'processname', 'procname', 'image', 'newprocessname', 'exe'],
  command: ['commandline', 'cmd', 'command', 'cmdline', 'processcommandline'],
  emailSender: ['sender', 'from', 'mailfrom', 'senderaddress'],
  emailRecipient: ['recipient', 'to', 'rcpt', 'rcptto', 'recipientaddress'],
  emailSubject: ['subject', 'emailsubject'],
  dnsQuery: ['qname', 'dnsquery', 'queryname', 'dns_query'],
  natSrcIpAddr: ['transip', 'natsrcip', 'natsourceip', 'xlatesrc'],
  natDestIpAddr: ['tranip', 'natdstip', 'natdestip', 'xlatedst'],
  natSrcIpPort: ['transport', 'natsrcport', 'xlatesport'],
  natDestIpPort: ['tranport', 'natdstport', 'xlatedport'],
  vlanId: ['vlan', 'vlanid'],
  domain: ['domain', 'domainname', 'targetdomainname', 'subjectdomainname', 'ntdomain'],
  reason: ['reason', 'failurereason', 'statusreason'],
  status: ['status', 'result', 'outcome', 'request_status'],
  durationMSec: ['durationms', 'elapsedms', 'duration_ms'],
  dbName: ['database', 'dbname', 'db'],
  sqlQuery: ['sql', 'sqlquery', 'statement'],
  cloudAccount: ['accountid', 'recipientaccountid', 'subscriptionid', 'projectid'],
  cloudRegion: ['region', 'awsregion', 'location'],
  containerName: ['containername', 'container', 'container_name'],
  podName: ['podname', 'pod', 'pod_name'],
};

const ALIAS_INDEX = (() => {
  const m = new Map();
  for (const [attr, list] of Object.entries(ALIASES)) for (const a of list) if (!m.has(a)) m.set(a, attr);
  return m;
})();

const MEANINGS = {
  srcIpAddr: 'Source IP address',
  destIpAddr: 'Destination IP address',
  srcIpPort: 'Source port',
  destIpPort: 'Destination port',
  ipProto: 'IP protocol',
  user: 'User / account name',
  hostName: 'Host or device name',
  eventSeverity: 'Severity',
  msg: 'Free-text message',
  infoURL: 'Requested URL',
  httpMethod: 'HTTP method',
  httpStatusCode: 'HTTP status code',
  httpUserAgent: 'HTTP user agent',
  policyName: 'Policy name',
  attackName: 'Attack type / name',
  sigId: 'Signature ID',
  fileName: 'File name',
  hashCode: 'File hash',
  procName: 'Process name',
  command: 'Command line',
  eventName: 'Event name',
};

const SECURITY_HINTS =
  /attack|threat|virus|malware|sig|violation|policy|action|severity|risk|alert|block|deny|user|account|ip|port|hash|file|proc|cmd|command|url|uri|request|method|status|geo|country|session|auth|login|logon/i;
const CLASSIFIER_HINT = /^(logid|eventid|event_id|eventcode|subtype|type|eventtype|event_type|msgid)$/i;
const ACTION_HINT = /^(action|act|disposition|request_status|decision|verdict)$/i;
const TIME_HINT =
  /^(time|date|timestamp|datetime|devicetime|eventtime|rt|start|end|ts|@timestamp|eventtime|creationtime|generatedtime|receivedtime|date_time|eventdate|starttime)$/i;

const norm = (k) =>
  String(k)
    .toLowerCase()
    .replace(/^.*\./, '')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_/g, '');
const normFull = (k) =>
  String(k)
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '');

const TYPE_OK = {
  IP: (t) => t === 'ip' || t === 'ipv6',
  uint16: (t) => t === 'int',
  uint32: (t) => t === 'int',
  uint64: (t) => t === 'int',
  DATE: (t) => ['timestamp', 'epoch'].includes(t),
  string: () => true,
};

export function camelCustomName(vendor, key) {
  const prefix =
    String(vendor || 'custom')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8) || 'custom';
  const parts = String(key)
    .replace(/\[0\]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return prefix + parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('');
}

function customType(t) {
  if (t === 'ip' || t === 'ipv6') return 'IP';
  if (t === 'int') return 'uint64';
  if (t === 'timestamp' || t === 'epoch') return 'DATE';
  return 'string';
}

export function suggestMappings(analysis, catalog, device = {}) {
  const byName = new Map(catalog.map((a) => [a.name, a]));
  const used = new Map();
  const out = [];
  for (const f of analysis.fields) {
    const key = f.label || f.key;
    let n = norm(key);
    const nf = normFull(f.key);
    let attr = ALIAS_INDEX.get(nf) || ALIAS_INDEX.get(n) || null;
    // CEF specifics
    if (f.cefHeader)
      attr = { signatureId: null, name: 'eventName', severity: 'eventSeverity' }[f.key] ?? null;
    if (f.leefHeader) attr = null;
    // value-type guided fallbacks
    if (attr && f.type === 'ip' && byName.get(attr) && byName.get(attr).type !== 'IP') attr = null;
    if (!attr && f.type === 'ip')
      attr = /dst|dest|server|target|^to$|remote_?addr/i.test(key)
        ? 'destIpAddr'
        : /src|source|client|^from$|^rhost$/i.test(key)
          ? 'srcIpAddr'
          : null;
    if (attr === 'ipProto' && f.typeVariants.some((t) => t !== 'int')) attr = null;
    if (
      attr === 'destIpPort' &&
      /^port\d*$/.test(f.key) &&
      out.length &&
      out[out.length - 1].layout === f.layout &&
      out[out.length - 1].attr === 'srcIpAddr'
    )
      attr = 'srcIpPort';
    let inferredFromPosition = false;
    if (!attr && f.pos && f.type === 'ip') {
      const ipCols = analysis.fields.filter(
        (x) => x.layout === f.layout && x.pos && x.type === 'ip' && !x.samples.every((v) => v === '0.0.0.0'),
      );
      const k = ipCols.findIndex((x) => x.id === f.id);
      if (k === 0) attr = 'srcIpAddr';
      if (k === 1) attr = 'destIpAddr';
      inferredFromPosition = k === 0 || k === 1;
    }
    if (attr === 'destIpPort' && n === 'port' && f.type !== 'int') attr = null;
    if (attr === 'httpStatusCode' && !(f.type === 'int')) attr = attr === 'httpStatusCode' ? 'status' : attr;
    if (attr === 'status' && f.type === 'int' && f.samples.every((s) => +s >= 100 && +s < 600))
      attr = 'httpStatusCode';

    let role = 'field';
    if (analysis.layouts.some((l) => l.id === f.layout && l.classifierField === f.key)) role = 'classifier';
    if (ACTION_HINT.test(norm(f.key))) role = 'action';
    if (TIME_HINT.test(norm(f.key)) || (['timestamp', 'epoch'].includes(f.type) && !attr)) role = 'timestamp';
    if (attr === 'eventSeverity') role = 'severity';

    let status;
    let note = '';
    const cat = attr ? byName.get(attr) : null;
    if (role === 'timestamp') {
      attr = 'deviceTime';
      status = 'standard';
      note = 'Converted into deviceTime';
    } else if (role === 'action') {
      attr = null;
      status = 'custom';
      note =
        'Action text kept as a custom attribute. eventAction is a numeric code — map only after verifying its value list in your FortiSIEM.';
    } else if (cat) {
      const okType = TYPE_OK[cat.type]
        ? f.typeVariants.every((t) => TYPE_OK[cat.type](t)) || !f.typeVariants.length
        : true;
      if (used.has(f.layout + attr) && attr !== 'eventSeverity') {
        status = 'custom';
        note = `${attr} is already mapped from "${used.get(f.layout + attr)}"`;
        attr = null;
      } else if (!okType && attr !== 'eventSeverity' && attr !== 'ipProto') {
        status = 'manual';
        note = `Sample values (${f.typeVariants.join('/')}) do not fit ${cat.type}`;
      } else status = cat.verified && !inferredFromPosition ? 'standard' : 'manual';
      if (inferredFromPosition)
        note =
          'Inferred from column order (first/second IP column) — confirm against the vendor log field reference.';
      if (status === 'manual' && !note)
        note =
          'Attribute is in the starter catalog but not confirmed against your FortiSIEM export — verify or import your attribute list.';
      if (attr === 'ipProto' && f.typeVariants.includes('string'))
        note =
          'Text protocol names need conversion to a protocol number — verify conversion function in Built-in Functions.';
      if (attr === 'eventSeverity' && f.typeVariants.includes('string'))
        note = 'Text severity converted to a 0-10 number with choose/when.';
    } else if (role === 'classifier') {
      status = 'custom';
      note = 'Used to assign eventType; also kept as a custom attribute.';
    } else if (SECURITY_HINTS.test(key) || f.type !== 'string') status = 'custom';
    else status = 'unmapped';

    if (attr && status !== 'custom' && status !== 'unmapped') used.set(f.layout + attr, f.key);
    const customName =
      status === 'custom' ? camelCustomName(device.vendor || analysis.vendor?.vendor, key) : null;
    out.push({
      fieldId: f.id,
      layout: f.layout,
      key: f.key,
      label: f.label || null,
      sample: f.samples[0] ?? '',
      type: f.type,
      optional: f.optional,
      quoted: f.quoted,
      hasSpaces: f.hasSpaces,
      pos: f.pos,
      cefHeader: f.cefHeader,
      leefHeader: f.leefHeader,
      meaning:
        MEANINGS[attr] ||
        (role === 'classifier'
          ? 'Event identifier / type'
          : role === 'action'
            ? 'Action taken'
            : role === 'timestamp'
              ? 'Event timestamp'
              : ''),
      role,
      attr: status === 'custom' ? customName : attr,
      status,
      customType: status === 'custom' ? customType(f.type) : null,
      include: status !== 'unmapped',
      note,
      securityRelevant: SECURITY_HINTS.test(key),
    });
  }
  // CEF/LEEF vendor/product/version header fields: keep out
  out.forEach((m) => {
    if (
      (m.cefHeader && ['cefVersion', 'deviceVendor', 'deviceProduct', 'deviceVersion'].includes(m.key)) ||
      (m.leefHeader && ['leefVersion', 'vendor', 'product', 'version', 'delimiter'].includes(m.key))
    ) {
      m.status = 'unmapped';
      m.include = false;
      m.attr = null;
      m.note = 'Header constant — used by the recognizer, not mapped.';
    }
  });
  return out;
}

export function severityFromText(v) {
  const s = String(v).toLowerCase();
  if (/emerg|alert|crit|fatal|very ?high/.test(s)) return 9;
  if (/err|high|severe|major/.test(s)) return 7;
  if (/warn|medium|moderate|minor/.test(s)) return 5;
  if (/notice|low/.test(s)) return 3;
  if (/info|informational|debug|none|unknown/.test(s)) return 1;
  return null;
}
