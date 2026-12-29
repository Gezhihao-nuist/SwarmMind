% W03 independent numerical reference, MATLAB (base functions only).
% Run this script in the editor. No toolboxes or path changes required.
root = fileparts(fileparts(mfilename('fullpath')));
report = jsondecode(fileread(fullfile(root,'evidence','W03','audit.json')));
rows = report.curve;
% Baseline: zero interference, no obstruction. Columns 1/2 are metres and band.
freq = [2.4e9; 5.8e9];
bw = [10e6; 20e6];
tx = [0; 10];
idx = rows(:,2) + 1;
watts = 1.380649e-23 * 290 .* bw(idx) .* 10^(7/10);
lambda = 299792458 ./ freq(idx);
gain = (lambda ./ (4*pi*rows(:,1))).^2;
rxW = 10.^((tx(idx)-30)./10) .* gain;
snr = rxW ./ watts;
ref = [-10*log10(gain), 10*log10(rxW*1000), 10*log10(watts*1000), ...
       10*log10(snr), bw(idx).*log2(1+snr)/1e6];
delta = max(abs(ref - rows(:,3:7)),[],1);
assert(size(ref,1)==12 && all(delta<=1e-6),'W03 budget mismatch');
% GW -- 40 m -- U01 -- 40 m -- U02. U02 serves one terminal 18.5 m below.
edge = find(rows(:,1)==40 & idx==2);
skip = find(rows(:,1)==80 & idx==2);
assert(ref(edge,4)>=23 && ref(skip,4)<23);
userSnr = (1e-3*(299792458/(freq(1)*4*pi*18.5))^2) / ...
          (1.380649e-23*290*bw(1)*10^0.7);
rate = min(bw(1)/1e6*log2(1+userSnr), ref(edge,5)/2);
assert(abs(rate-report.chain(1).stats.share_mbps)<=1e-6);
assert(report.chain(2).stats.served==0 && report.chain(2).stats.isolated==1);
fprintf('W03 MATLAB %s PASS. 12 links, 60 values, max error %.10g, two-hop %.7f Mb/s\n', ...
        version, max(delta), rate);
