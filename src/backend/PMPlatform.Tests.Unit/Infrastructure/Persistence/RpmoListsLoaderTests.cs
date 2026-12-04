using System.Text.RegularExpressions;
using PMPlatform.Infrastructure.Persistence;

namespace PMPlatform.Tests.Unit.Infrastructure.Persistence;

/// <summary>The English names RPMO's list values are given on load (2 Dec 2026), the file holding their Arabic alone.</summary>
public sealed partial class RpmoListsLoaderTests
{
    [Fact]
    public void EachListValueHasOneEnglishNameWithNoArabicInIt()
    {
        Assert.NotEmpty(RpmoListsLoader.EnglishNames);
        Assert.All(RpmoListsLoader.EnglishNames, name =>
        {
            Assert.False(string.IsNullOrWhiteSpace(name.English));
            Assert.DoesNotMatch(ArabicLetter(), name.English);
            Assert.Matches(ArabicLetter(), name.Arabic);
        });
        Assert.Equal(
            RpmoListsLoader.EnglishNames.Length,
            RpmoListsLoader.EnglishNames.Select(name => (name.Catalogue, name.Arabic)).Distinct().Count());
    }

    [GeneratedRegex(@"\p{IsArabic}", RegexOptions.CultureInvariant)]
    private static partial Regex ArabicLetter();
}
