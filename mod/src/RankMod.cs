using System;
using System.Collections.Generic;
using System.Globalization;
using Proto;
using TMPro;
using UnityEngine;
using UnityEngine.UI;
using Yx.ModSdk;
using Yx.ModSdk.Unity;
using Yx.Shared;

namespace YxpRank
{
    public sealed class RankMod : YxMod
    {
        sealed class Option
        {
            public string Panel;
            public int Id;
            public Transform Root;
            public Selectable Control;
            public GameObject Badge;
            public bool Active, InHand;
        }

        readonly List<Option> _items = new List<Option>();
        UiKit _ui;
        Transform _advanceAnchor, _exchangeAnchor;
        GameObject _advanceHint, _exchangeHint;
        int _round, _level, _used;
        bool _onButton;
        float _next, _sent;
        bool _busy, _available;
        string _key = "", _published = "", _lastError = "", _painted = "";

        public override void OnLoad(ModContext ctx)
        {
            _ui = new UiKit(ctx);
            _available = ctx.Native.IsAvailable("rank");
            if (!_available) { ctx.Log.Warn("未找到侧栏原生库"); return; }
            var hooks = ctx.Hooks.Group("yxprank");
            hooks.Postfix("TalentSelectionItem", "SetData", 2, Talent);
            hooks.Postfix("BattleDaoYunSelectionItem", "SetData", 2, Dao);
            hooks.Postfix("CareerSelectionCell", "UpdateContent", 1, CareerCell);
            hooks.Postfix("CardPanel", "ApplyReplacement", 2, Replaced);
            if (!hooks.Complete) ctx.Log.Warn("部分角标不可用 " + hooks.Missing);
        }

        void Replaced(HookContext h)
        {
            var bm = BattleManager.Instance;
            var state = bm == null ? null : bm.currentGameStatus;
            if (state == null || state.isEnded || bm.isSpectating || bm.isRealtimeSpectating) return;
            BeginRound(state.round);
            _used++;
        }

        void BeginRound(int round)
        {
            if (_round != round) _used = 0;
            _round = round;
        }

        void Talent(HookContext h)
        {
            var item = (TalentSelectionItem)h.Instance;
            Track("talent", item.talentId, item.toggle);
        }

        void Dao(HookContext h)
        {
            var item = (BattleDaoYunSelectionItem)h.Instance;
            Track("dao", item.cardId, item.toggle);
        }

        void CareerCell(HookContext h)
        {
            var item = (CareerSelectionCell)h.Instance;
            var data = (CareerSelectionData)h.Args[0];
            Track("career", (int)data.career, item.transform.GetComponent<Button>());
        }

        void Track(string panel, int id, Selectable control)
        {
            if (control == null) return;
            for (int i = 0; i < _items.Count; i++)
            {
                Option old = _items[i];
                if (old.Control != control) continue;
                if (old.Id != id) { Clear(old); old.Id = id; _painted = ""; }
                return;
            }
            _items.Add(new Option { Panel = panel, Id = id, Root = control.transform, Control = control });
            _painted = "";
        }

        static string N(int n) { return n.ToString(CultureInfo.InvariantCulture); }
        static string Append(string list, int n) { return list.Length == 0 ? N(n) : list + "," + N(n); }

        static bool Shown(BattlePanel battle, string name)
        {
            var p = battle.panel.FindSubPanel(name);
            return p != null && p.isShow;
        }

        string Panel(BattlePanel battle, SelectionData pending)
        {
            if (battle == null || battle.panel == null) return "";
            if (Shown(battle, "CareerSelectionPanel")) return "career";
            if (Shown(battle, "TalentSelectionPanel"))
            {
                var p = battle.FindILRSubPanel<TalentSelectionPanel>();
                if (p != null && !p.isExternalMode) return "talent";
            }
            if (Shown(battle, "BattleDaoYunSelectionPanel")) return "dao";
            if (pending == null || !Shown(battle, "XianMoPanel")) return "";
            var chooser = battle.FindILRSubPanel<XianMoPanel>();
            if (chooser == null || chooser.isWindowCollapsed) return "";
            var items = chooser.xianMoStrategyItems;
            for (int i = 0; i < items.Count; i++)
                Track("strategy", items[i].strategyId, items[i].toggle);
            int skip = 0;
            for (int i = 0; i < pending.pendings.Count; i++)
                if (XianMoModule.IsSkipStrategy(pending.pendings[i])) skip = pending.pendings[i];
            Track("strategy", skip, chooser.FindComponent<Button>("SkipButton", false));
            return "strategy";
        }

        // Only the local preparation panel owns these lists. Ignore preview and opponent cards.
        void TrackCard(CardItem item, bool inHand)
        {
            if (item == null || item.cardInfo == null || item.cardInfo.id == 0) return;
            Transform root = item.GetMoveableRectTransform();
            if (root == null) root = item.transform;
            if (root == null || !root.gameObject.activeInHierarchy) return;
            for (int i = 0; i < _items.Count; i++)
            {
                var tag = _items[i];
                if (tag.Panel != "cards" || tag.Root != root) continue;
                if (tag.Id != item.cardInfo.id || tag.InHand != inHand) { Clear(tag); _painted = ""; }
                tag.Id = item.cardInfo.id;
                tag.InHand = inHand;
                tag.Active = true;
                return;
            }
            _items.Add(new Option { Panel = "cards", Id = item.cardInfo.id, Root = root, Active = true, InHand = inHand });
            _painted = "";
        }

        void CollectCards(CardPanel panel)
        {
            if (panel == null) return;
            var hand = panel.GetHandCards();
            if (hand != null)
                for (int i = 0; i < hand.Count; i++) TrackCard(hand[i], true);
            var grids = panel.GetCardGrids();
            if (grids != null)
                for (int i = 0; i < grids.Count; i++)
                    if (grids[i] != null && grids[i].unlocked) TrackCard(grids[i].GetCard(), false);
        }

        void FindHintAnchors(BattlePanel battle, CardPanel cards)
        {
            Transform advance = null, exchange = null;
            bool onButton = false;
            if (cards != null && cards.panel != null && cards.panel.isShow)
            {
                var ready = battle.readyLayer;
                var self = ready == null ? null : ready.playerSelfInfoItem;
                if (self != null && self.transform != null && _level > 0 && _level < 5)
                {
                    var button = self.FindComponent<Button>("LevelUpBtn", false);
                    onButton = button != null && button.gameObject.activeInHierarchy;
                    if (onButton) advance = button.transform;
                    else
                    {
                        // The game hides LevelUpBtn until its requirements are met.
                        var level = self.FindComponent<TextMeshProUGUI>("LevelText", false);
                        if (level != null) advance = level.transform;
                    }
                }
                var area = cards.replaceArea;
                if (area != null && area.transform != null)
                {
                    var label = area.FindComponent<TextMeshProUGUI>("ReplaceChanceLabel", false);
                    if (label != null) exchange = label.transform;
                }
            }
            if (advance == _advanceAnchor && exchange == _exchangeAnchor && _onButton == onButton) return;
            _advanceAnchor = advance;
            _exchangeAnchor = exchange;
            _onButton = onButton;
            ClearHints();
            _painted = "";
        }

        int PendingRealm(List<SelectionData> choices)
        {
            if (choices == null) return 0;
            for (int i = choices.Count - 1; i >= 0; i--)
            {
                var pick = choices[i];
                if (pick == null || pick.selected > 0 || pick.pendings == null) continue;
                for (int j = 0; j < _items.Count; j++)
                    if (_items[j].Panel == "talent" && _items[j].Active && pick.pendings.Contains(_items[j].Id))
                        return pick.id;
            }
            return 0;
        }

        // Use the local player's committed choices only. Never select a toggle to discover its ID.
        string Read()
        {
            var bm = BattleManager.Instance;
            var state = bm == null ? null : bm.currentGameStatus;
            if (state == null || state.isEnded || state.gameMode == GameMode.ReviewMode ||
                bm.isSpectating || bm.isRealtimeSpectating || bm.selfHasShowSettled) return "";
            var me = state.GetSelfBattlePlayerData();
            var priv = state.playerPrivateData;
            if (me == null || me.settled || me.characterId <= 0 || me.uid != GameClientUtil.uid ||
                priv == null || priv.uid != me.uid) return "";
            BeginRound(state.round);
            _level = (int)me.level;
            var x = priv.xianMoData;
            string chosen = "";
            SelectionData pending = null;
            if (x != null && x.strategies != null)
                for (int i = 0; i < x.strategies.Count; i++)
                {
                    var pick = x.strategies[i];
                    if (pick == null || pick.pendings == null || pick.id > state.round) continue;
                    if (pick.selected > 0 && pick.pendings.Contains(pick.selected))
                        chosen = Append(chosen, pick.selected);
                    else if (pick.id == state.round && pick.selected == 0) pending = pick;
                }
            var battle = ILRPanelBase.FindILRPanel<BattlePanel>();
            string panel = Panel(battle, pending);
            for (int i = 0; i < _items.Count; i++) _items[i].Active = false;
            var cards = battle == null || battle.panel == null ? null : battle.FindILRSubPanel<CardPanel>();
            CollectCards(cards);
            FindHintAnchors(battle, cards);
            string ids = "", cardIds = "", handIds = "";
            for (int i = _items.Count - 1; i >= 0; i--)
            {
                Option o = _items[i];
                if (o.Panel == "cards")
                {
                    if (o.Active)
                    {
                        cardIds = Append(cardIds, o.Id);
                        if (o.InHand) handIds = Append(handIds, o.Id);
                    }
                    else { Clear(o); _items.RemoveAt(i); }
                    continue;
                }
                if (o.Root == null || o.Control == null) { Clear(o); _items.RemoveAt(i); continue; }
                o.Active = o.Id > 0 && o.Panel == panel && o.Root.gameObject.activeInHierarchy &&
                    o.Control.interactable && (panel != "strategy" || pending.pendings.Contains(o.Id));
                if (o.Active) ids = Append(ids, o.Id);
                else Clear(o);
            }
            int realm = panel == "talent" ? PendingRealm(priv.talentSelectionDatas) : 0;
            return "\"hero\":" + N(me.characterId) + ",\"round\":" + N(Math.Max(1, state.round)) +
                ",\"career\":" + N((int)me.career) + ",\"strategies\":[" + chosen +
                "],\"panel\":\"" + panel + "\",\"options\":[" + ids + "],\"realm\":" + N(realm) +
                ",\"level\":" + N(_level) + ",\"exchangesLeft\":" + N(priv.replaceCardChance) +
                ",\"exchangesUsed\":" + N(_used) + ",\"hand\":[" + handIds + "],\"cards\":[" + cardIds + "]";
        }

        public override void OnUpdate()
        {
            float now = Time.realtimeSinceStartup;
            if (!_available || now < _next) return;
            _next = now + .15f;
            string data = Read();
            if (data.Length == 0) BeginRound(0);
            bool changed = data != _key;
            if (changed) { _key = data; ClearAll(); }
            if (_busy || (data == _published && (data.Length == 0 || now - _sent < (NeedsReply() ? .25f : 1.5f)))) return;
            _sent = now;
            string input = data.Length == 0 ? "{}" : "{" + data + ",\"key\":" + Json.Serialize(data) + "}";
            Context.Native.Call("rank", "exchange", input, Receive);
            _published = data;
            _busy = true;
        }

        bool NeedsReply() { return _painted != _key; }

        void Receive(string text)
        {
            _busy = false;
            var reply = Json.ParseObject(text);
            string error = Json.GetString(reply, "error", "");
            if (error != "" && error != _lastError) Context.Log.Warn(error);
            _lastError = error;
            if (!NeedsReply() || Json.GetString(reply, "key", "") != _key || Read() != _key) return;
            var choices = Json.GetArray(reply, "choices");
            if (choices == null) return;
            PaintResults(choices, false);
            var cards = Json.GetArray(reply, "cards");
            if (cards != null) PaintResults(cards, true);
            PaintHints(reply);
            _painted = _key;
        }

        void PaintResults(List<object> results, bool cards)
        {
            for (int i = 0; i < results.Count; i++)
            {
                var row = results[i] as Dictionary<string, object>;
                if (row == null) continue;
                int id = (int)Json.GetNumber(row, "id", -1);
                int rank = (int)Json.GetNumber(row, "rank", 0);
                bool star = Json.GetBool(row, "star", false);
                string percent = Json.GetString(row, "percent", "—");
                string score = Json.GetString(row, "score", "—") + (Json.GetBool(row, "low", false) ? "*" : "");
                for (int j = 0; j < _items.Count; j++)
                {
                    var o = _items[j];
                    if (!o.Active || o.Id != id || (o.Panel == "cards") != cards) continue;
                    Clear(o);
                    if (cards)
                    {
                        bool keep = o.InHand && Json.GetBool(row, "keep", false);
                        bool swap = Json.GetBool(row, "swap", false);
                        bool lowest = Json.GetBool(row, "lowest", false);
                        string mark = keep ? (lowest ? "低·留 " : "留 ") : swap ? "换? " : lowest ? "低 " : "";
                        var tone = keep ? Keep : swap ? Swap : Normal;
                        o.Badge = Badge(o.Root, mark + score, mark.Length > 0 ? 100f : 64f, tone);
                    }
                    else
                    {
                        string title = rank == 0 ? "—" : (star ? "★ " : "") + "#" + N(rank) + "  " + percent;
                        var tone = star ? Gold : Normal;
                        string caption = rank == 0 ? title : title + "  " + score + "分";
                        o.Badge = Badge(o.Root, caption, rank == 0 ? 64f : 218f, tone);
                    }
                }
            }
        }

        static readonly Color Normal = new Color(.04f,.19f,.17f,.95f);
        static readonly Color Gold = new Color(.96f,.76f,.3f,.98f);
        static readonly Color Keep = new Color(.02f,.39f,.23f,.98f);
        static readonly Color Swap = new Color(.70f,.19f,.09f,.98f);
        static readonly string[] Realms = { "", "炼气", "筑基", "金丹", "元婴", "化神" };

        void PaintHints(Dictionary<string, object> reply)
        {
            ClearHints();
            int peak = (int)Json.GetNumber(reply, "peak", 0);
            if (_advanceAnchor != null && peak > 0 && _level >= 1 && _level < 5)
            {
                int left = peak - _round;
                string timing = left > 0 ? "还有" + N(left) + "轮" :
                    left == 0 ? "本轮突破高峰" : "已过高峰" + N(-left) + "轮";
                string text = Realms[_level + 1] + " · " + timing;
                if (Json.GetBool(reply, "peakLow", false)) text += "*";
                _advanceHint = Badge(_advanceAnchor, text, 196f, left == 0 ? Gold : Normal, 5f, true);
            }
            int target = (int)Json.GetNumber(reply, "target", -1);
            int remaining = (int)Json.GetNumber(reply, "remaining", -1);
            if (_exchangeAnchor != null && target >= 0 && remaining >= 0)
            {
                string text = "建议换" + N(target) + "次 · 还可换" + N(remaining);
                if (Json.GetBool(reply, "exchangeLow", false)) text += "*";
                _exchangeHint = Badge(_exchangeAnchor, text, 202f, Normal, 6f, true);
            }
        }

        GameObject Badge(Transform root, string text, float width, Color color, float y = 4f, bool centered = false)
        {
            var parent = root as RectTransform;
            if (!centered && parent != null && parent.rect.width > 8f)
                width = Mathf.Min(width, parent.rect.width - 8f);
            var size = new Vector2(width, centered ? 36f : 32f);
            var badge = _ui.Row(root, centered ? "YxpHint" : "YxpRank", Vector2.zero, size, color);
            badge.GetComponent<Image>().raycastTarget = false;
            var rect = (RectTransform)badge.transform;
            // Keep the entire tag above the card, including the score on choice cards.
            float x = centered ? .5f : 1f;
            rect.anchorMin = rect.anchorMax = new Vector2(x, 1f);
            rect.pivot = new Vector2(x, 0f);
            rect.anchoredPosition = new Vector2(centered ? 0f : -4f, y);
            var label = _ui.Label(rect, "Rank", text, Vector2.zero, size, 21f);
            label.raycastTarget = false;
            label.alignment = TextAlignmentOptions.Center;
            label.enableWordWrapping = false;
            label.enableAutoSizing = true;
            label.fontSizeMin = 13;
            label.fontSizeMax = 21;
            label.color = color == Gold ? new Color(.19f,.11f,.03f,1f) : Color.white;
            return badge;
        }

        void ClearHints()
        {
            if (_advanceHint != null) { _advanceHint.SetActive(false); UnityEngine.Object.Destroy(_advanceHint); }
            if (_exchangeHint != null) { _exchangeHint.SetActive(false); UnityEngine.Object.Destroy(_exchangeHint); }
            _advanceHint = _exchangeHint = null;
        }

        static void Clear(Option o)
        {
            if (o.Badge != null) { o.Badge.SetActive(false); UnityEngine.Object.Destroy(o.Badge); }
            o.Badge = null;
        }

        void ClearAll()
        {
            ClearHints();
            for (int i = 0; i < _items.Count; i++) Clear(_items[i]);
            _painted = "";
        }

        public override void OnDisable() { ClearAll(); _items.Clear(); }
    }
}
